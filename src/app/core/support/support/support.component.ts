import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
} from "@angular/core";
import { WINDOW_TOKEN, LOCAL_STORAGE_TOKEN } from "../../../utils/di-tokens";
import { SyncState } from "../../session/session-states/sync-state.enum";
import { SwUpdate } from "@angular/service-worker";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../../../environments/environment";
import { SessionInfo, SessionSubject } from "../../session/auth/session-info";
import { firstValueFrom } from "rxjs";
import { MatExpansionModule } from "@angular/material/expansion";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltipModule } from "@angular/material/tooltip";
import { BackupService } from "../../admin/backup/backup.service";
import { LocalDeviceResetService } from "../../database/local-device-reset.service";
import { DownloadService } from "../../export/download-service/download.service";
import { SyncStateSubject } from "../../session/session-type";
import { KeycloakAuthService } from "../../session/auth/keycloak/keycloak-auth.service";
import { CurrentUserSubject } from "../../session/current-user-subject";
import { Entity } from "../../entity/model/entity";
import { RemotePouchDatabase } from "../../database/pouchdb/remote-pouch-database";
import { DatabaseResolverService } from "../../database/database-resolver.service";
import { PouchDatabase } from "../../database/pouchdb/pouch-database";
import { Database } from "../../database/database";
import { findExistingDbs } from "../../database/existing-dbs";
import { LAST_SYNC_KEY_PREFIX } from "#src/bootstrap-reset";
import { HintBoxComponent } from "#src/app/core/common-components/hint-box/hint-box.component";
import { AssistantService } from "#src/app/core/setup/assistant.service";
import { Clipboard } from "@angular/cdk/clipboard";

/** A database of this app, as shown for troubleshooting */
export interface DatabaseDetails {
  name: string;
  /** stored in this browser, rather than on the server */
  isLocal: boolean;
  adapter: string;
  /** used by the app in the current mode */
  inUse: boolean;
  lastSync?: string;
  syncState?: string;
  documents?: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-support",
  templateUrl: "./support.component.html",
  styleUrls: ["./support.component.scss"],
  imports: [
    MatExpansionModule,
    MatButtonModule,
    MatTooltipModule,
    HintBoxComponent,
  ],
})
export class SupportComponent implements OnInit {
  private readonly localStorage = inject(LOCAL_STORAGE_TOKEN);
  private syncState = inject(SyncStateSubject);
  private sessionSubject = inject(SessionSubject);
  private currentUserSubject = inject(CurrentUserSubject);
  private sw = inject(SwUpdate);
  private databaseResolver = inject(DatabaseResolverService);
  private http = inject(HttpClient);
  private backupService = inject(BackupService);
  private readonly localDeviceResetService = inject(LocalDeviceResetService);
  private downloadService = inject(DownloadService);
  private window = inject<Window>(WINDOW_TOKEN);
  protected readonly assistantService = inject(AssistantService);
  private readonly clipboard = inject(Clipboard);

  sessionInfo: SessionInfo;
  currentUser: Entity;
  currentSyncState: string;
  lastRemoteLogin: string;
  storageInfo = signal<string | undefined>(undefined);
  storagePersistent = signal<boolean | undefined>(undefined);
  swStatus: string;
  swLog = "not available";
  userAgent: string;
  appVersion: string;
  databases = signal<DatabaseDetails[]>([]);
  useIndexeddbAdapter: boolean = environment.use_indexeddb_adapter;
  sessionType: string = environment.session_type;

  /** in online-only mode there is no local database to export */
  usesLocalDatabase = signal(false);

  ngOnInit() {
    this.userAgent = this.window.navigator.userAgent;
    this.sessionInfo = this.sessionSubject.value;
    this.currentUser = this.currentUserSubject.value;
    this.appVersion = environment.appVersion;
    this.initCurrentSyncState();
    this.initLastRemoteLogin();
    this.initStorageInfo();
    this.initSwStatus();
    return this.initDatabases();
  }

  private initCurrentSyncState() {
    switch (this.syncState.value) {
      case SyncState.COMPLETED:
        this.currentSyncState = "synced";
        return;
      case SyncState.STARTED:
        this.currentSyncState = "in progress";
        return;
      default:
        this.currentSyncState = "unsynced";
    }
  }

  private initLastRemoteLogin() {
    this.lastRemoteLogin =
      this.localStorage.getItem(KeycloakAuthService.LAST_AUTH_KEY) || "never";
  }

  private async initStorageInfo() {
    const storage = this.window.navigator?.storage;
    if (!storage) {
      return;
    }

    try {
      const [estimateResult, persistedResult] = await Promise.allSettled([
        storage.estimate(),
        storage.persisted(),
      ]);

      if (persistedResult.status === "fulfilled") {
        this.storagePersistent.set(persistedResult.value);
      }

      const estimate =
        estimateResult.status === "fulfilled"
          ? estimateResult.value
          : undefined;
      if (
        Number.isFinite(estimate?.usage) &&
        Number.isFinite(estimate?.quota)
      ) {
        const used = estimate.usage / 1048576;
        const available = estimate.quota / 1048576;
        this.storageInfo.set(
          `${used.toFixed(2)}MB / ${available.toFixed(2)}MB`,
        );
      }
    } catch {
      // Storage information is unavailable in some browser contexts.
    }
  }

  private initSwStatus() {
    if (this.sw.isEnabled) {
      this.swStatus = "enabled";
    } else {
      this.swStatus = "not enabled";
    }
    this.window.navigator.serviceWorker.ready
      .then(() =>
        firstValueFrom(this.http.get("/ngsw/state", { responseType: "text" })),
      )
      .then((res) => (this.swLog = res));
  }

  /**
   * List the databases stored in this browser, whichever mode the app runs in,
   * together with the database it is currently using.
   */
  private async initDatabases() {
    this.usesLocalDatabase.set(
      !(this.databaseResolver.getDatabase() instanceof RemotePouchDatabase),
    );

    // all of them, as the app also uses a notifications database besides the app database
    const active = (
      await Promise.all(
        this.databaseResolver
          .getInitializedDatabases()
          .map((db) => this.readActiveDatabase(db)),
      )
    ).filter((db) => !!db);

    const existing = await findExistingDbs(this.window);
    const databases: DatabaseDetails[] = (
      existing?.list(this.localStorage) ?? []
    ).map(
      (db) =>
        // a remote database never matches a local one, even with the same name:
        // the server's notifications DB is named like the legacy local one
        active.find((inUse) => inUse.isLocal && inUse.name === db.name) ?? {
          name: db.name,
          isLocal: true,
          adapter: db.adapter,
          inUse: false,
          lastSync: db.lastSync,
        },
    );

    // the remote databases, and local ones IndexedDB does not list (e.g. in the demo mode)
    databases.unshift(...active.filter((db) => !databases.includes(db)));

    this.databases.set(databases);
  }

  private async readActiveDatabase(
    db: Database,
  ): Promise<DatabaseDetails | undefined> {
    // without a login (the /support page is public) no database is initialized,
    // and waiting for one that never opens would block the whole page
    if (!(db instanceof PouchDatabase) || !db.isInitialized()) {
      return undefined;
    }
    const isLocal = !(db instanceof RemotePouchDatabase);

    try {
      const info = await (await db.getPouchDBOnceReady()).info();
      return {
        name: info.db_name,
        isLocal,
        adapter:
          typeof info["adapter"] === "string" ? info["adapter"] : db.adapter,
        inUse: true,
        documents: `${info.doc_count} (update sequence ${info.update_seq})`,
        lastSync: isLocal
          ? (this.localStorage.getItem(LAST_SYNC_KEY_PREFIX + info.db_name) ??
            undefined)
          : undefined,
        syncState: isLocal ? this.currentSyncState : undefined,
      };
    } catch {
      return undefined;
    }
  }

  copyDetails() {
    // This is sent even without submitting the crash report.
    const debugInfo = {
      user: {
        id: this.sessionInfo?.id,
        email: this.sessionInfo?.email,
        name: this.sessionInfo?.name,
      },
      level: "debug",
      extra: {
        currentUser: this.currentUser?.getId(),
        currentSyncState: this.currentSyncState,
        lastRemoteLogin: this.lastRemoteLogin,
        swStatus: this.swStatus,
        userAgent: this.userAgent,
        swLog: this.swLog,
        storageInfo: this.storageInfo(),
        storagePersistent: this.storagePersistent(),
        databases: this.databases(),
        useIndexeddbAdapter: this.useIndexeddbAdapter,
        sessionType: this.sessionType,
        timestamp: new Date().toISOString(),
      },
    };

    this.clipboard.copy(JSON.stringify(debugInfo, null, 2));
  }

  async resetLocalDevice() {
    await this.localDeviceResetService.resetLocalDevice();
  }

  async downloadLocalDatabase() {
    const backup = await this.backupService.getDatabaseExport();
    await this.downloadService.triggerDownload(
      backup,
      "json",
      "aamdigital_data_" + new Date().toISOString(),
    );
  }
}
