import { Entity, EntityConstructor } from "../../core/entity/model/entity";
import { EMPTY, merge, Observable } from "rxjs";
import { EntityMapperService } from "../../core/entity/entity-mapper/entity-mapper.service";
import { EntityRegistry } from "../../core/entity/database-entity.decorator";
import { EntitySchemaService } from "../../core/entity/schema/entity-schema.service";
import {
  buffer,
  catchError,
  debounceTime,
  filter,
  map,
  mergeAll,
  share,
  shareReplay,
} from "rxjs/operators";
import { Logging } from "../../core/logging/logging.service";
import { isNotPermittedError } from "../../core/logging/error-classification";
import { SafeUrl } from "@angular/platform-browser";
import { FileDatatype } from "./file.datatype";
import { waitForChangeTo } from "../../core/session/session-states/session-utils";
import { SyncState } from "../../core/session/session-states/sync-state.enum";
import { SyncStateSubject } from "../../core/session/session-type";
import {
  HttpClient,
  HttpEvent,
  HttpEventType,
  HttpProgressEvent,
  HttpResponse,
  HttpStatusCode,
} from "@angular/common/http";
import { ProgressComponent } from "./progress/progress.component";
import { MatSnackBar } from "@angular/material/snack-bar";
import { inject, Injectable } from "@angular/core";
import { ShowFileComponent } from "./show-file/show-file.component";
import { MatDialog } from "@angular/material/dialog";
import { AlertService } from "../../core/alerts/alert.service";
import { SyncFailedError } from "../../core/database/pouchdb/synced-pouch-database";

/**
 * What {@link FileService.removeAllFiles} did with the files of a record:
 * - `deleted`: the files were deleted
 * - `kept`: nothing was deleted, e.g. because the record still exists on the server
 * - `no-files`: there was nothing to delete, no files are stored for the record
 */
export type FilesRemovalResult = "deleted" | "kept" | "no-files";

/**
 * How long no further record must have been deleted before the file cleanup starts.
 * Longer than the "Undo" message is shown (8 seconds, see `EntityActionsService`),
 * because a deleted file cannot be restored.
 */
export const FILE_CLEANUP_DELAY = 10_000;

/**
 * This service allow handles the logic for files/attachments.
 * Files can be uploaded, shown and removed.
 */
@Injectable()
export abstract class FileService {
  protected snackbar: MatSnackBar = inject(MatSnackBar);
  protected dialog: MatDialog = inject(MatDialog);
  protected httpClient: HttpClient = inject(HttpClient, {
    optional: true,
  });
  protected alertService = inject(AlertService);
  protected entityMapper = inject(EntityMapperService);
  protected entities = inject(EntityRegistry);
  protected syncState = inject(SyncStateSubject);
  protected schemaService = inject(EntitySchemaService);

  /**
   * Delete the files of records once these are deleted.
   * Called once at app start (see `FileModule`), only for the service that stores the
   * files of records: other subclasses must not listen for deleted records as well.
   */
  startFileCleanup() {
    this.syncState
      // Only start listening to changes once the initial sync has been completed
      .pipe(waitForChangeTo(SyncState.COMPLETED))
      .subscribe(() => this.deleteFilesOfDeletedEntities());
  }

  private deleteFilesOfDeletedEntities() {
    const deletions = merge(
      ...this.getEntitiesWithFileDataType().map((entityType) =>
        this.entityMapper.receiveUpdates(entityType),
      ),
    ).pipe(
      // the files of a record that was only purged from this device are still needed
      filter(({ type, purged }) => type === "remove" && !purged),
      share(),
    );

    // "Undo" is only offered after the last record of a bulk action: wait for all of them
    deletions
      .pipe(
        buffer(deletions.pipe(debounceTime(FILE_CLEANUP_DELAY))),
        mergeAll(),
      )
      .subscribe(({ entity }) => {
        this.removeAllFiles(entity).subscribe({
          next: (result) =>
            Logging.debug("Files of a removed record", result, entity.getId()),
          error: (err) => this.logFailedFilesRemoval(err, entity),
        });
      });
  }

  private logFailedFilesRemoval(err: unknown, entity: Entity) {
    const message = "Could not clean up files of a removed record";
    // only the type: record ids have no place in remote monitoring
    const context = { entityType: entity.getType() };

    // already logged by the sync itself
    if (err instanceof SyncFailedError) {
      Logging.debug(message, err, context);
    } else {
      Logging.warn(message, err, context);
    }
  }

  private getEntitiesWithFileDataType() {
    const entitiesWithFiles: EntityConstructor[] = [];
    for (const entity of this.entities.values()) {
      if (
        this.entityHasFileProperty(entity) &&
        !entitiesWithFiles.includes(entity)
      ) {
        entitiesWithFiles.push(entity);
      }
    }
    return entitiesWithFiles;
  }

  private entityHasFileProperty(entity: EntityConstructor): boolean {
    for (const prop of entity.schema.values()) {
      if (this.isFileDataType(prop.dataType)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Whether values of the given datatype are stored as file attachments.
   *
   * Resolved through the datatype instance rather than comparing the name to
   * `FileDatatype.dataType`, so that datatypes extending it (like "photo") are covered too.
   */
  private isFileDataType(dataType: string): boolean {
    return (
      !!dataType &&
      this.schemaService.getDatatypeOrDefault(dataType) instanceof FileDatatype
    );
  }

  /**
   * Removes the file
   * @param entity
   * @param property of the entity which points to a file
   */
  abstract removeFile(entity: Entity, property: string): Observable<any>;

  /**
   * Removes all files linked with an entity that has been deleted.
   *
   * Called for every deletion in the local database (but not for a purge). The record may
   * still exist on the server, e.g. if the server refused the deletion:
   * implementations storing files on a server must only delete them once the server
   * confirms the deletion of the record, and if it was not restored on this device since.
   * @param entity
   * @returns what happened to the files: `deleted` only if they really were deleted,
   *   `kept` if they were left in place, `no-files` if none are stored for the record.
   *   Errors if this could not be determined or the deletion failed.
   */
  abstract removeAllFiles(entity: Entity): Observable<FilesRemovalResult>;

  /**
   * If a file is available, downloads this file and shows it in a new tab.
   * @param entity
   * @param property where a file previously has been uploaded
   */
  showFile(entity: Entity, property: string): void {
    const obs = this.httpClient
      .get(this.getShowFileUrl(entity, property), {
        responseType: "blob",
        reportProgress: true,
        observe: "events",
        headers: { "ngsw-bypass": "" },
      })
      .pipe(shareReplay());
    this.reportProgress($localize`Loading "${entity[property]}"`, obs);
    obs.pipe(filter((e) => e.type === HttpEventType.Response)).subscribe({
      next: (e: HttpResponse<Blob>) => {
        const fileURL = URL.createObjectURL(e.body);
        const win = window.open(fileURL, "_blank");
        if (!win || win.closed || typeof win.closed == "undefined") {
          // When it takes more than a few (2-5) seconds to open the file, the browser might block the popup
          this.dialog.open(ShowFileComponent, { data: fileURL });
        }
      },
      error: (err) => {
        let errorMessage: string;
        if (err?.status === HttpStatusCode.NotFound) {
          errorMessage = $localize`:File Download Error Message:File attachment "${entity[property]}" not found.`;
        } else if (isNotPermittedError(err)) {
          errorMessage = $localize`:File Download Error Message:You do not have permission to open this file.`;
        } else {
          Logging.warn(
            "Could not download file",
            err,
            entity?.getId(),
            property,
          );
          errorMessage = $localize`:File Download Error Message:Failed to download file attachment. Please try again.`;
        }

        this.alertService.addWarning(errorMessage);
      },
    });
  }
  /**
   * Template method to be request a file, so that it can be used in the default showFile implementation
   */
  protected abstract getShowFileUrl(entity: Entity, property: string): string;

  /**
   * Loads the file and returns it as a blob.
   * @param entity
   * @param property
   */
  abstract loadFile(entity: Entity, property: string): Observable<SafeUrl>;

  /**
   * Uploads the file
   * @param file to be uploaded
   * @param entity
   * @param property where the information about the file should be stored
   */
  abstract uploadFile(
    file: File,
    entity: Entity,
    property: string,
  ): Observable<any>;

  protected reportProgress(
    message: string,
    obs: Observable<HttpEvent<any> | any>,
  ) {
    const progress = obs.pipe(
      filter(
        (e) =>
          e.type === HttpEventType.DownloadProgress ||
          e.type === HttpEventType.UploadProgress,
      ),
      map((e: HttpProgressEvent) => Math.round(100 * (e.loaded / e.total))),
      // `progress` is handed to ProgressComponent's template as `config.progress | async`,
      // a second, independent subscription to this same (unshared) observable, with no
      // error handler of its own. Without this, an error here would be rethrown by the
      // AsyncPipe to Angular's global ErrorHandler. The caller handles the actual error
      // on its own subscription to `obs`, so here it's enough to end the progress bar.
      catchError(() => EMPTY),
    );
    const ref = this.snackbar.openFromComponent(ProgressComponent, {
      data: { message, progress },
    });
    progress.subscribe({ complete: () => ref.dismiss() });
  }
}
