import { inject, Injectable } from "@angular/core";
import { HttpStatusCode } from "@angular/common/http";
import {
  catchError,
  concatMap,
  last,
  map,
  shareReplay,
  tap,
} from "rxjs/operators";
import { defer, EMPTY, from, Observable, of, throwError } from "rxjs";
import { Entity } from "#src/app/core/entity/model/entity";
import { FileService, FilesRemovalResult } from "./file.service";
import { Logging } from "#src/app/core/logging/logging.service";
import { ObservableQueue, runOnce } from "./observable-queue/observable-queue";
import { DomSanitizer, SafeUrl } from "@angular/platform-browser";
import { environment } from "#src/environments/environment";
import { NAVIGATOR_TOKEN } from "#src/app/utils/di-tokens";
import { NotAvailableOfflineError } from "#src/app/core/session/not-available-offline.error";
import { DatabaseResolverService } from "#src/app/core/database/database-resolver.service";
import { SyncedPouchDatabase } from "#src/app/core/database/pouchdb/synced-pouch-database";
import { failedHttpResponse } from "#src/app/utils/failed-http-response";

/**
 * Stores the files in the CouchDB.
 * See {@link https://docs.couchdb.org/en/3.2.2-docs/intro/api.html?highlight=attachments#attachments}
 * Running upload and download processes are shown with progress bars.
 */
@Injectable()
export class CouchdbFileService extends FileService {
  private sanitizer = inject(DomSanitizer);
  private databaseResolver = inject(DatabaseResolverService);
  private navigator = inject<Navigator>(NAVIGATOR_TOKEN);

  private attachmentsUrl = `${environment.DB_PROXY_PREFIX}/${Entity.DATABASE}-attachments`;
  private requestQueue = new ObservableQueue();
  private cache: { [key: string]: Observable<string> } = {};
  /** the sync that all currently waiting file cleanups share, until it starts */
  private nextCleanupSync?: Observable<void>;

  uploadFile(file: File, entity: Entity, property: string): Observable<any> {
    if (!this.navigator.onLine) {
      return throwError(() => new NotAvailableOfflineError("File Attachments"));
    }

    const obs = this.requestQueue.add(
      this.runFileUpload(file, entity, property),
    );
    this.reportProgress($localize`Uploading "${file.name}"`, obs);
    const path = `${entity.getId()}/${property}`;
    const cached: Observable<string> = obs.pipe(
      last(),
      map(() => URL.createObjectURL(file)),
      // the uploader handles the failure; `loadFile` subscribers during the upload must not receive it
      catchError(() => EMPTY),
      shareReplay(),
    );
    this.cache[path] = cached;
    // drop a failed upload right away (`obs` is already running, this starts no request):
    // a later `loadFile` would load nothing, instead of the stored file
    obs.subscribe({
      error: () => {
        // a newer upload of the same file may have replaced this entry already
        if (this.cache[path] === cached) {
          delete this.cache[path];
        }
      },
    });
    return obs;
  }

  private runFileUpload(file: File, entity: Entity, property: string) {
    const attachmentPath = `${this.attachmentsUrl}/${entity.getId()}`;
    return this.ensureDocIsSynced().pipe(
      concatMap(() => this.getAttachmentsDocument(attachmentPath)),
      concatMap(({ _rev }) =>
        this.httpClient.put(`${attachmentPath}/${property}?rev=${_rev}`, file, {
          headers: { "ngsw-bypass": "" },
          reportProgress: true,
          observe: "events",
        }),
      ),
    );
  }

  /**
   * For permission checks to work correctly, the Entity must be available server-side already.
   * Manually send this doc to the DB here because sync is only happening at slower intervals.
   *
   * Deferred: the sync must only start when the job's turn in the queue comes.
   * @private
   */
  private ensureDocIsSynced(): Observable<void> {
    return defer(() => {
      const mainDb = this.databaseResolver.getDatabase();
      return (
        (mainDb as SyncedPouchDatabase)?.ensureSynced?.() ?? Promise.resolve()
      );
    });
  }

  private getAttachmentsDocument(
    attachmentPath: string,
  ): Observable<{ _rev: string }> {
    return this.httpClient
      .get<{ _id: string; _rev: string }>(attachmentPath)
      .pipe(
        catchError((err) => {
          if (err.status === HttpStatusCode.NotFound) {
            return this.httpClient
              .put<{ rev: string }>(attachmentPath, {})
              .pipe(map((res) => ({ _rev: res.rev })));
          }
          throw err;
        }),
      );
  }

  removeFile(entity: Entity, property: string) {
    if (!this.navigator.onLine) {
      return throwError(() => new NotAvailableOfflineError("File Attachments"));
    }

    return this.requestQueue.add(this.runFileRemoval(entity, property));
  }

  private runFileRemoval(entity: Entity, property: string) {
    const path = `${entity.getId()}/${property}`;
    return this.httpClient
      .get<{ _rev: string }>(`${this.attachmentsUrl}/${entity.getId()}`)
      .pipe(
        concatMap(({ _rev }) =>
          this.httpClient.delete(`${this.attachmentsUrl}/${path}?rev=${_rev}`),
        ),
        tap(() => delete this.cache[path]),
        catchError((err) => {
          if (err.status === HttpStatusCode.NotFound) {
            return of({ ok: true });
          } else {
            throw err;
          }
        }),
      );
  }

  /**
   * This cleanup only has an effect on database-only deployments (without the replication-backend).
   * The replication-backend deletes the files together with their record itself: this request then
   * finds no files any more, or is refused as "not permitted", because access to files is checked
   * on their record, which is already gone. Both are expected there.
   */
  removeAllFiles(entity: Entity): Observable<FilesRemovalResult> {
    return this.requestQueue.add(
      this.runAllFilesRemoval(entity, this.getCleanupSync()),
    );
  }

  /**
   * One sync for all file cleanups that are queued before it starts,
   * because many records can be deleted at once.
   * A sync that is already running may have missed a later deletion: that one gets a new sync.
   */
  private getCleanupSync(): Observable<void> {
    this.nextCleanupSync ??= defer(() => {
      this.nextCleanupSync = undefined;
      return this.ensureDocIsSynced();
    }).pipe(runOnce());
    return this.nextCleanupSync;
  }

  private runAllFilesRemoval(
    entity: Entity,
    sync: Observable<void>,
  ): Observable<FilesRemovalResult> {
    return sync.pipe(
      concatMap(() => this.isDeletedOnServer(entity)),
      concatMap((deleted) =>
        deleted ? this.isDeletedLocally(entity) : of(false),
      ),
      concatMap((deleted) =>
        deleted
          ? this.deleteAttachmentsDocument(entity)
          : of<FilesRemovalResult>("kept"),
      ),
    );
  }

  private deleteAttachmentsDocument(
    entity: Entity,
  ): Observable<FilesRemovalResult> {
    const attachmentPath = `${this.attachmentsUrl}/${entity.getId()}`;
    return this.httpClient.get<{ _rev: string }>(attachmentPath).pipe(
      concatMap(({ _rev }) =>
        this.httpClient.delete(`${attachmentPath}?rev=${_rev}`),
      ),
      map((): FilesRemovalResult => "deleted"),
      catchError((err) => {
        if (failedHttpResponse(err)?.status === HttpStatusCode.NotFound) {
          return of<FilesRemovalResult>("no-files");
        }
        throw err;
      }),
    );
  }

  /**
   * A deletion in the local database is not always a deletion on the server
   * (e.g. if the server refused it).
   * Deleting the files then would destroy them although their record still exists.
   */
  private isDeletedOnServer(entity: Entity): Observable<boolean> {
    return this.httpClient
      .get(
        `${environment.DB_PROXY_PREFIX}/${Entity.DATABASE}/${entity.getId()}`,
      )
      .pipe(
        map(() => false),
        catchError((err) => {
          if (failedHttpResponse(err)?.status === HttpStatusCode.NotFound) {
            return of(true);
          }
          throw err;
        }),
      );
  }

  /**
   * The deletion can be undone after the sync, while the file cleanup is still waiting.
   * The restored record is then missing on the server until the next sync.
   */
  private isDeletedLocally(entity: Entity): Observable<boolean> {
    return from(this.databaseResolver.getDatabase().get(entity.getId())).pipe(
      map(() => false),
      catchError((err) => {
        if (err?.status === HttpStatusCode.NotFound) {
          return of(true);
        }
        throw err;
      }),
    );
  }

  protected override getShowFileUrl(entity: Entity, property: string): string {
    return `${this.attachmentsUrl}/${entity.getId()}/${property}`;
  }

  loadFile(
    entity: Entity,
    property: string,
    throwErrors: boolean = false,
  ): Observable<SafeUrl> {
    const path = `${entity.getId()}/${property}`;
    if (!this.cache[path]) {
      this.cache[path] = this.httpClient
        .get(`${this.attachmentsUrl}/${path}`, {
          responseType: "blob",
        })
        .pipe(
          map((blob) => URL.createObjectURL(blob)),
          catchError((err) => {
            if (err?.status === 404) {
              // a file field pointing to an attachment that does not exist
              Logging.debug(
                "Could not load file",
                err,
                entity?.getId(),
                property,
              );
            } else {
              Logging.warn(
                "Could not load file",
                err,
                entity?.getId(),
                property,
              );
            }

            if (throwErrors) {
              throw err;
            } else {
              return of("");
            }
          }),
          shareReplay(),
        );
    }
    return this.cache[path].pipe(
      map((url) => this.sanitizer.bypassSecurityTrustUrl(url)),
    );
  }
}
