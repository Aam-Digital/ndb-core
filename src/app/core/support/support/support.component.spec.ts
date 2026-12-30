import { ComponentFixture, TestBed, waitForAsync } from "@angular/core/testing";

import { SupportComponent } from "./support.component";
import { BehaviorSubject, of } from "rxjs";
import { SwUpdate } from "@angular/service-worker";
import { WINDOW_TOKEN } from "../../../utils/di-tokens";
import {
  HttpClient,
  provideHttpClient,
  withInterceptorsFromDi,
  withXhr,
} from "@angular/common/http";
import { MatDialogModule } from "@angular/material/dialog";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { PouchDatabase } from "../../database/pouchdb/pouch-database";
import { BackupService } from "../../admin/backup/backup.service";
import { LocalDeviceResetService } from "../../database/local-device-reset.service";
import { DownloadService } from "../../export/download-service/download.service";
import { KeycloakAuthService } from "../../session/auth/keycloak/keycloak-auth.service";
import { SyncStateSubject } from "../../session/session-type";
import { Entity } from "../../entity/model/entity";
import { CurrentUserSubject } from "../../session/current-user-subject";
import { SessionInfo, SessionSubject } from "../../session/auth/session-info";
import { TEST_USER } from "../../user/demo-user-generator.service";
import { SyncedPouchDatabase } from "../../database/pouchdb/synced-pouch-database";
import { RemotePouchDatabase } from "../../database/pouchdb/remote-pouch-database";
import { DatabaseResolverService } from "../../database/database-resolver.service";
import { LAST_SYNC_KEY_PREFIX } from "#src/bootstrap-reset";

describe("SupportComponent", () => {
  let component: SupportComponent;
  let fixture: ComponentFixture<SupportComponent>;
  const testUser: SessionInfo = { name: TEST_USER, id: TEST_USER, roles: [] };
  const userEntity = new Entity(TEST_USER);
  const mockSW = { isEnabled: false };
  let mockDB: Partial<SyncedPouchDatabase>;
  const testDbName = TEST_USER + "-" + Entity.DATABASE;
  const mockResolver = {
    getDatabase: () => mockDB as any,
    getInitializedDatabases: () => [mockDB as any],
  };
  const storageEstimate = vi.fn();
  const storagePersisted = vi.fn();
  const listIndexedDbs = vi.fn();
  const mockWindow = {
    indexedDB: { databases: listIndexedDbs },
    navigator: {
      userAgent: "mock user agent",
      storage: {
        estimate: storageEstimate,
        persisted: storagePersisted,
      },
      serviceWorker: { getRegistrations: () => [], ready: Promise.resolve() },
    },
  };

  beforeEach(async () => {
    localStorage.clear();
    storageEstimate.mockReset();
    storagePersisted.mockReset();
    listIndexedDbs.mockReset().mockResolvedValue([]);
    mockDB = Object.create(SyncedPouchDatabase.prototype);
    mockResolver.getDatabase = () => mockDB as any;
    mockResolver.getInitializedDatabases = () => [mockDB as any];
    Object.defineProperty(mockDB, "LAST_SYNC_KEY", {
      value: LAST_SYNC_KEY_PREFIX + testDbName,
    });
    mockDB.isInitialized = () => true;
    mockDB.adapter = "indexeddb";
    mockDB.getPouchDB = () =>
      ({ name: testDbName, adapter: "indexeddb" }) as any;
    mockDB.getPouchDBOnceReady = vi.fn().mockReturnValue(
      Promise.resolve({
        info: () =>
          Promise.resolve({
            db_name: testDbName,
            doc_count: 1,
            update_seq: 2,
          }),
      } as any),
    );
    mockDB.destroy = vi.fn();

    await TestBed.configureTestingModule({
      imports: [SupportComponent, MatDialogModule, NoopAnimationsModule],
      providers: [
        {
          provide: SessionSubject,
          useValue: new BehaviorSubject(testUser),
        },
        {
          provide: CurrentUserSubject,
          useValue: new BehaviorSubject(userEntity),
        },
        { provide: SwUpdate, useValue: mockSW },
        { provide: PouchDatabase, useValue: mockDB },
        { provide: WINDOW_TOKEN, useValue: mockWindow },
        {
          provide: BackupService,
          useValue: {
            getDatabaseExport: vi.fn(),
          },
        },
        {
          provide: LocalDeviceResetService,
          useValue: { resetLocalDevice: vi.fn() },
        },
        { provide: DownloadService, useValue: null },
        { provide: DatabaseResolverService, useValue: mockResolver },
        SyncStateSubject,
        provideHttpClient(withXhr(), withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  beforeEach(waitForAsync(() => {
    fixture = TestBed.createComponent(SupportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it("should initialize application information", () => {
    expect(component.sessionInfo).toBe(testUser);
    expect(component.currentUser).toBe(userEntity);
    expect(component.currentSyncState).toBe("unsynced");
    expect(component.lastRemoteLogin).toBe("never");
    expect(component.swStatus).toBe("not enabled");
    expect(component.userAgent).toBe("mock user agent");
  });

  it("should list the database in use with its details", async () => {
    listIndexedDbs.mockResolvedValue([
      { name: "_pouch_" + testDbName, version: 10 ** 13 },
    ]);

    await component.ngOnInit();

    expect(component.usesLocalDatabase()).toBe(true);
    // listed once, although it is both in use and stored in IndexedDB
    expect(component.databases()).toEqual([
      {
        name: testDbName,
        isLocal: true,
        adapter: "indexeddb",
        inUse: true,
        documents: "1 (update sequence 2)",
        lastSync: undefined,
        syncState: "unsynced",
      },
    ]);
  });

  it("should keep a database in use listed when its details cannot be read", async () => {
    mockDB.getPouchDBOnceReady = vi
      .fn()
      .mockReturnValue(
        Promise.resolve({ info: () => Promise.reject("not reachable") } as any),
      );
    listIndexedDbs.mockResolvedValue([
      { name: "_pouch_" + testDbName, version: 10 ** 13 },
    ]);

    await component.ngOnInit();

    expect(component.databases()).toEqual([
      {
        name: testDbName,
        isLocal: true,
        adapter: "indexeddb",
        inUse: true,
        lastSync: undefined,
        syncState: "unsynced",
        documents: undefined,
      },
    ]);
  });

  it("should mark the notifications database in use as well", async () => {
    const notificationsDbName = TEST_USER + "-notifications";
    const notificationsDb = Object.create(SyncedPouchDatabase.prototype);
    notificationsDb.isInitialized = () => true;
    notificationsDb.adapter = "indexeddb";
    notificationsDb.getPouchDB = () => ({
      name: notificationsDbName,
      adapter: "indexeddb",
    });
    notificationsDb.getPouchDBOnceReady = () =>
      Promise.resolve({
        info: () =>
          Promise.resolve({
            db_name: notificationsDbName,
            doc_count: 3,
            update_seq: 3,
          }),
      });
    mockResolver.getInitializedDatabases = () => [
      mockDB as any,
      notificationsDb,
    ];
    listIndexedDbs.mockResolvedValue([
      { name: "_pouch_" + testDbName, version: 10 ** 13 },
      { name: "_pouch_" + notificationsDbName, version: 10 ** 13 },
    ]);

    await component.ngOnInit();

    expect(component.databases().map((db) => [db.name, db.inUse])).toEqual([
      [testDbName, true],
      [notificationsDbName, true],
    ]);
  });

  it("should show the local databases before the details of the remote one are loaded", async () => {
    let completeInfo: (info: any) => void;
    const remoteDb = Object.create(RemotePouchDatabase.prototype);
    remoteDb.isInitialized = () => true;
    remoteDb.adapter = "http";
    remoteDb.getPouchDB = () => ({ name: "/db/app", adapter: "http" });
    remoteDb.getPouchDBOnceReady = () =>
      Promise.resolve({
        info: () => new Promise((resolve) => (completeInfo = resolve)),
      });
    mockResolver.getDatabase = () => remoteDb;
    mockResolver.getInitializedDatabases = () => [remoteDb];
    listIndexedDbs.mockResolvedValue([
      { name: "_pouch_" + testDbName, version: 10 ** 13 },
    ]);

    const initialized = component.ngOnInit();

    await vi.waitFor(() =>
      expect(component.databases().map((db) => db.name)).toEqual([testDbName]),
    );

    // only requested after the local databases are shown
    await vi.waitFor(() => expect(completeInfo).toBeDefined());
    completeInfo({ db_name: "app", doc_count: 5, update_seq: 7 });
    await initialized;

    expect(component.databases().map((db) => db.name)).toEqual([
      "app",
      testDbName,
    ]);
  });

  it("should list the local databases that are not used in online-only mode", async () => {
    const lastSync = new Date("2022-01-01").toISOString();
    localStorage.setItem(LAST_SYNC_KEY_PREFIX + testDbName, lastSync);
    const remoteDb = Object.create(RemotePouchDatabase.prototype);
    remoteDb.isInitialized = () => true;
    remoteDb.adapter = "http";
    remoteDb.getPouchDB = () => ({ name: "/db/app", adapter: "http" });
    remoteDb.getPouchDBOnceReady = () =>
      Promise.resolve({
        info: () =>
          Promise.resolve({ db_name: "app", doc_count: 5, update_seq: 7 }),
      });
    mockResolver.getDatabase = () => remoteDb;
    mockResolver.getInitializedDatabases = () => [remoteDb];
    listIndexedDbs.mockResolvedValue([
      { name: "_pouch_" + testDbName, version: 10 ** 13 },
    ]);

    await component.ngOnInit();

    expect(component.usesLocalDatabase()).toBe(false);
    expect(component.databases()).toEqual([
      {
        name: "app",
        isLocal: false,
        adapter: "http",
        inUse: true,
        documents: "5 (update sequence 7)",
        lastSync: undefined,
        syncState: undefined,
      },
      {
        name: testDbName,
        isLocal: true,
        adapter: "indexeddb",
        inUse: false,
        // the last sync of a database the app is not using is what support needs here
        lastSync,
      },
    ]);
  });

  it("should display the storage estimate", async () => {
    storageEstimate.mockResolvedValue({
      usage: 1572864,
      quota: 10485760,
    });
    storagePersisted.mockResolvedValue(true);

    await component.ngOnInit();
    fixture.detectChanges();

    expect(component.storageInfo()).toBe("1.50MB / 10.00MB");
    expect(component.storagePersistent()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain("1.50MB / 10.00MB");
    expect(fixture.nativeElement.textContent).toContain("Persistent storage");
    expect(fixture.nativeElement.textContent).toContain("Yes");
  });

  it("should correctly read sync and remote login status from local storage", async () => {
    const lastSync = new Date("2022-01-01").toISOString();
    localStorage.setItem(mockDB.LAST_SYNC_KEY, lastSync);
    const lastRemoteLogin = new Date("2022-01-02").toISOString();
    localStorage.setItem(KeycloakAuthService.LAST_AUTH_KEY, lastRemoteLogin);

    await component.ngOnInit();

    expect(component.databases()[0].lastSync).toBe(lastSync);
    expect(component.lastRemoteLogin).toBe(lastRemoteLogin);
    localStorage.clear();
  });

  it("should display the service worker logs after they are available", async () => {
    vi.useFakeTimers();
    try {
      const exampleLog = "example service worker log";
      vi.spyOn(TestBed.inject(HttpClient), "get").mockReturnValue(
        of(exampleLog),
      );

      component.ngOnInit();
      await vi.advanceTimersByTimeAsync(0);

      expect(component.swLog).toBe(exampleLog);
    } finally {
      vi.useRealTimers();
    }
  });
});
