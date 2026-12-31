import type { Mock } from "vitest";
import { TestBed } from "@angular/core/testing";

import { CouchdbFileService } from "./couchdb-file.service";
import { FileModule } from "./file.module";
import { FILE_CLEANUP_DELAY, FileService } from "./file.service";
import { ComponentRegistry } from "../../dynamic-components";
import {
  HttpClient,
  HttpErrorResponse,
  HttpEvent,
  HttpEventType,
  HttpStatusCode,
} from "@angular/common/http";
import { MatDialog } from "@angular/material/dialog";
import {
  BehaviorSubject,
  firstValueFrom,
  lastValueFrom,
  NEVER,
  of,
  Subject,
  throwError,
} from "rxjs";
import { ShowFileComponent } from "./show-file/show-file.component";
import { Entity } from "../../core/entity/model/entity";
import { EntityMapperService } from "../../core/entity/entity-mapper/entity-mapper.service";
import { MatSnackBar } from "@angular/material/snack-bar";
import { UpdatedEntity } from "../../core/entity/model/entity-update";
import {
  DatabaseEntity,
  entityRegistry,
  EntityRegistry,
} from "../../core/entity/database-entity.decorator";
import { DatabaseField } from "../../core/entity/database-field.decorator";
import { FileDatatype } from "./file.datatype";
import { PhotoDatatype } from "./photo.datatype";
import { DefaultDatatype } from "../../core/entity/default-datatype/default.datatype";
import { SyncState } from "../../core/session/session-states/sync-state.enum";
import { SyncStateSubject } from "../../core/session/session-type";
import { map } from "rxjs/operators";
import { DomSanitizer, SafeUrl } from "@angular/platform-browser";
import { environment } from "../../../environments/environment";
import { NAVIGATOR_TOKEN } from "../../utils/di-tokens";
import { NotAvailableOfflineError } from "../../core/session/not-available-offline.error";
import { NotPermittedError } from "../../core/permissions/not-permitted.error";
import { ConnectivityError, ServerError } from "../../utils/backend-errors";
import { DatabaseResolverService } from "../../core/database/database-resolver.service";
import { SyncFailedError } from "../../core/database/pouchdb/synced-pouch-database";
import { AlertService } from "../../core/alerts/alert.service";
import { toTypedHttpError } from "../../utils/typed-http-error.interceptor";

/** a record type whose only attachment field uses the "photo" datatype extending "file" */
@DatabaseEntity("PhotoOnlyFileTestEntity")
class PhotoOnlyFileTestEntity extends Entity {
  @DatabaseField({ dataType: PhotoDatatype.dataType }) picture: string;
}

describe("CouchdbFileService", () => {
  let service: CouchdbFileService;
  let mockHttp: any;
  let mockDialog: any;
  let mockSnackbar: any;
  let mockAlertService: any;
  let dismiss: Mock;
  let updates: Subject<UpdatedEntity<Entity>>;
  let receiveUpdates: Mock;
  const attachmentUrlPrefix = `${environment.DB_PROXY_PREFIX}/${Entity.DATABASE}-attachments`;
  let mockNavigator;
  let mockDb: { ensureSynced: Mock; get: Mock };
  let registeredEntityForTest = false;

  beforeEach(() => {
    mockHttp = {
      get: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    };
    mockDialog = {
      open: vi.fn(),
    };
    updates = new Subject();
    receiveUpdates = vi.fn((entityType) =>
      entityType === Entity ? updates : NEVER,
    );
    mockSnackbar = {
      openFromComponent: vi.fn(),
    };
    dismiss = vi.fn();
    mockSnackbar.openFromComponent.mockReturnValue({ dismiss } as any);
    mockAlertService = {
      addWarning: vi.fn(),
    };
    Entity.schema.set("testProp", {
      dataType: FileDatatype.dataType,
    });
    if (!entityRegistry.has("Entity")) {
      entityRegistry.add("Entity", Entity as any);
      registeredEntityForTest = true;
    }
    mockDb = {
      ensureSynced: vi.fn(),
      get: vi.fn(),
    };
    mockDb.ensureSynced.mockResolvedValue(undefined);
    // the record is deleted in the local database
    mockDb.get.mockResolvedValue(undefined);
    mockNavigator = { onLine: true };

    TestBed.configureTestingModule({
      providers: [
        CouchdbFileService,
        { provide: HttpClient, useValue: mockHttp },
        { provide: MatSnackBar, useValue: mockSnackbar },
        { provide: MatDialog, useValue: mockDialog },
        { provide: AlertService, useValue: mockAlertService },
        {
          provide: EntityMapperService,
          useValue: { receiveUpdates },
        },
        { provide: EntityRegistry, useValue: entityRegistry },
        {
          provide: SyncStateSubject,
          useValue: of(SyncState.COMPLETED),
        },
        {
          provide: DomSanitizer,
          useValue: {
            bypassSecurityTrustUrl: (val: string) => val,
          },
        },
        {
          provide: DatabaseResolverService,
          useValue: { getDatabase: () => mockDb },
        },
        { provide: NAVIGATOR_TOKEN, useValue: mockNavigator },
        { provide: DefaultDatatype, useClass: FileDatatype, multi: true },
        { provide: DefaultDatatype, useClass: PhotoDatatype, multi: true },
      ],
    });
    service = TestBed.inject(CouchdbFileService);
    service.startFileCleanup();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Entity.schema.delete("testProp");
    if (registeredEntityForTest) {
      entityRegistry.delete("Entity");
      registeredEntityForTest = false;
    }
  });

  /** a failed request to the database, as the HTTP interceptor delivers it */
  function failedDbRequest(status: number, body?: object) {
    return toTypedHttpError(new HttpErrorResponse({ status, error: body }), {
      method: "GET",
      url: `${environment.DB_PROXY_PREFIX}/${Entity.DATABASE}/Entity:testId`,
    });
  }

  function failRequests(error: unknown) {
    mockHttp.get.mockReturnValue(throwError(() => error));
  }

  /** the body of a 401 that is about permissions, not about an expired session */
  const NOT_PERMITTED = {
    error: "User is not permitted",
    message: "unauthorized",
  };

  /** let the server answer whether the record still exists, which has files */
  function mockServer(recordExists: boolean) {
    const notFound = () =>
      throwError(
        () => new HttpErrorResponse({ status: HttpStatusCode.NotFound }),
      );
    mockHttp.get.mockImplementation((url: string) => {
      if (url.startsWith(attachmentUrlPrefix)) {
        return of({ _rev: "test_rev" });
      }
      return recordExists ? of({ _id: "x" }) : notFound();
    });
    mockHttp.delete.mockReturnValue(of({ ok: true }));
  }

  it("should delete the files of a record deleted on the server", async () => {
    vi.useFakeTimers();
    try {
      mockServer(false);

      updates.next({ entity: new Entity("testId"), type: "remove" });
      await vi.advanceTimersByTimeAsync(FILE_CLEANUP_DELAY);

      expect(mockHttp.get).toHaveBeenCalledWith(
        `${environment.DB_PROXY_PREFIX}/${Entity.DATABASE}/Entity:testId`,
      );
      expect(mockHttp.delete).toHaveBeenCalledWith(
        `${attachmentUrlPrefix}/Entity:testId?rev=test_rev`,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("should keep the files of a record that still exists on the server (e.g. because it refused the deletion)", async () => {
    vi.useFakeTimers();
    try {
      mockServer(true);

      updates.next({ entity: new Entity("testId"), type: "remove" });
      await vi.advanceTimersByTimeAsync(FILE_CLEANUP_DELAY);

      expect(mockHttp.get).toHaveBeenCalledWith(
        `${environment.DB_PROXY_PREFIX}/${Entity.DATABASE}/Entity:testId`,
      );
      expect(mockHttp.delete).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should only start the file cleanup once no further record was deleted for a while", async () => {
    vi.useFakeTimers();
    try {
      mockServer(false);

      updates.next({ entity: new Entity("first"), type: "remove" });
      await vi.advanceTimersByTimeAsync(FILE_CLEANUP_DELAY - 1);
      updates.next({ entity: new Entity("second"), type: "remove" });
      await vi.advanceTimersByTimeAsync(FILE_CLEANUP_DELAY - 1);
      expect(mockDb.ensureSynced).not.toHaveBeenCalled();
      expect(mockHttp.delete).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(mockHttp.delete.mock.calls.map(([url]) => url)).toEqual([
        `${attachmentUrlPrefix}/Entity:first?rev=test_rev`,
        `${attachmentUrlPrefix}/Entity:second?rev=test_rev`,
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should ignore records that were only purged from the local database", async () => {
    vi.useFakeTimers();
    try {
      mockServer(false);

      updates.next({
        entity: new Entity("testId"),
        type: "remove",
        purged: true,
      });
      await vi.advanceTimersByTimeAsync(FILE_CLEANUP_DELAY);

      expect(mockDb.ensureSynced).not.toHaveBeenCalled();
      expect(mockHttp.get).not.toHaveBeenCalled();
      expect(mockHttp.delete).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should not touch the server before the local changes are synchronized", async () => {
    mockServer(false);
    let failSync!: (err: Error) => void;
    mockDb.ensureSynced.mockReturnValue(
      new Promise<void>((_resolve, reject) => {
        failSync = reject;
      }),
    );

    const result = firstValueFrom(service.removeAllFiles(new Entity("testId")));
    const rejected = expect(result).rejects.toThrow("sync failed");
    await Promise.resolve();

    expect(mockDb.ensureSynced).toHaveBeenCalled();
    expect(mockHttp.get).not.toHaveBeenCalled();
    expect(mockHttp.delete).not.toHaveBeenCalled();

    failSync(new Error("sync failed"));
    await rejected;

    expect(mockHttp.get).not.toHaveBeenCalled();
    expect(mockHttp.delete).not.toHaveBeenCalled();
  });

  it.each<[number, object?]>([
    [HttpStatusCode.Unauthorized, NOT_PERMITTED],
    [HttpStatusCode.Forbidden],
    [HttpStatusCode.InternalServerError],
    [0],
  ])(
    "should keep the files and rethrow if checking the record fails with status %s",
    async (status, body) => {
      const error = failedDbRequest(status, body);
      mockHttp.get.mockImplementation((url: string) =>
        url.startsWith(attachmentUrlPrefix)
          ? of({ _rev: "test_rev" })
          : throwError(() => error),
      );

      await expect(
        firstValueFrom(service.removeAllFiles(new Entity("testId"))),
      ).rejects.toBe(error);

      expect(mockHttp.delete).not.toHaveBeenCalled();
    },
  );

  it("should not delete the files before the server has answered whether the record exists", async () => {
    mockServer(false);
    const recordLookup = new Subject<unknown>();
    mockHttp.get.mockImplementation((url: string) =>
      url.startsWith(attachmentUrlPrefix)
        ? of({ _rev: "test_rev" })
        : recordLookup,
    );

    const result = firstValueFrom(service.removeAllFiles(new Entity("testId")));
    await vi.waitFor(() => expect(recordLookup.observed).toBe(true));
    expect(mockHttp.delete).not.toHaveBeenCalled();

    recordLookup.error(
      new HttpErrorResponse({ status: HttpStatusCode.NotFound }),
    );
    await result;
    expect(mockHttp.delete).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void, "debug" | "warn", unknown]>([
    ["deleted files", () => mockServer(false), "debug", "deleted"],
    ["kept files", () => mockServer(true), "debug", "kept"],
    [
      "a record without files",
      () => failRequests(failedDbRequest(HttpStatusCode.NotFound)),
      "debug",
      "no-files",
    ],
    [
      "a server error when checking the record",
      () => failRequests(failedDbRequest(500)),
      "warn",
      expect.any(ServerError),
    ],
    [
      "a missing permission when checking the record",
      () => failRequests(failedDbRequest(401, NOT_PERMITTED)),
      "debug",
      expect.any(NotPermittedError),
    ],
    [
      "a missing permission for the files of a deleted record",
      () =>
        mockHttp.get.mockImplementation((url: string) =>
          throwError(() =>
            url.startsWith(attachmentUrlPrefix)
              ? failedDbRequest(401, NOT_PERMITTED)
              : failedDbRequest(HttpStatusCode.NotFound),
          ),
        ),
      "debug",
      expect.any(NotPermittedError),
    ],
    [
      "a server error when deleting the files of a deleted record",
      () => {
        mockServer(false);
        mockHttp.delete.mockReturnValue(throwError(() => failedDbRequest(500)));
      },
      "warn",
      expect.any(ServerError),
    ],
    [
      "a failed sync, which has logged its failure already",
      () =>
        mockDb.ensureSynced.mockRejectedValue(
          new SyncFailedError(new Error("sync failed")),
        ),
      "debug",
      expect.any(SyncFailedError),
    ],
    [
      "being offline",
      () =>
        mockDb.ensureSynced.mockRejectedValue(
          new NotAvailableOfflineError("sync"),
        ),
      "debug",
      expect.any(NotAvailableOfflineError),
    ],
  ])(
    "should log the outcome for the files of a removed record: %s",
    async (_, arrange, level, outcome) => {
      arrange();
      // through the real `Logging`, which decides whether a failure is expected
      const log = {
        debug: vi.spyOn(console, "debug").mockImplementation(() => {}),
        warn: vi.spyOn(console, "warn").mockImplementation(() => {}),
      };

      vi.useFakeTimers();
      try {
        updates.next({ entity: new Entity("testId"), type: "remove" });
        await vi.advanceTimersByTimeAsync(FILE_CLEANUP_DELAY);
      } finally {
        vi.useRealTimers();
      }

      expect(log[level]).toHaveBeenCalledWith(
        expect.any(String),
        outcome,
        expect.anything(),
      );
      if (level === "debug") {
        expect(log.warn).not.toHaveBeenCalled();
      }
    },
  );

  it("should watch record types whose only attachment field is a photo", () => {
    // "photo" is a datatype extending "file", so comparing dataType names misses it
    expect(receiveUpdates).toHaveBeenCalledWith(PhotoOnlyFileTestEntity);
  });

  it("should add a attachment to a existing document", async () => {
    vi.useFakeTimers();
    try {
      mockHttp.get.mockReturnValue(of({ _rev: "test_rev" }));
      mockHttp.put.mockReturnValue(of({ ok: true }));
      const file = new File([], "file.name", { type: "image/png" });
      const entity = new Entity("testId");

      service.uploadFile(file, entity, "testProp").subscribe();
      await vi.advanceTimersByTimeAsync(0);

      expect(mockHttp.get).toHaveBeenCalledWith(
        expect.stringContaining(`${attachmentUrlPrefix}/Entity:testId`),
      );
      expect(mockHttp.put).toHaveBeenCalledWith(
        expect.stringContaining(
          `${attachmentUrlPrefix}/Entity:testId/testProp?rev=test_rev`,
        ),
        expect.anything(),
        expect.anything(),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("should create attachment document if it does not exist yet (and complete a sync first)", async () => {
    mockHttp.get.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    mockHttp.put.mockReturnValue(of({ rev: "newRev" }));
    const file = new File([], "file.name", { type: "image/png" });
    const entity = new Entity("testId");

    await lastValueFrom(service.uploadFile(file, entity, "testProp"));

    // newly created entity has to be synced to server db for permission checks of attachment upload
    expect(mockDb.ensureSynced).toHaveBeenCalled();
    expect(mockHttp.put).toHaveBeenCalledWith(
      `${attachmentUrlPrefix}/Entity:testId`,
      {},
    );
    expect(mockHttp.put).toHaveBeenCalledWith(
      `${attachmentUrlPrefix}/Entity:testId/testProp?rev=newRev`,
      expect.anything(),
      expect.anything(),
    );
  });

  it.each([
    [404, false], // the file field points to a missing attachment
    [0, false], // offline
    [401, true], // without a reason (an expired session says so, see the interceptor)
    [403, false], // a file the user may not read
    [500, true],
  ])(
    "reports a file that fails to load with status %s only if the failure is unexpected",
    async (status, reported) => {
      // as the HTTP interceptor delivers a failed request to the database
      const failure = toTypedHttpError(new HttpErrorResponse({ status }), {
        method: "GET",
        url: `${environment.DB_PROXY_PREFIX}/app-attachments/failing/logo`,
      });
      mockHttp.get.mockReturnValue(throwError(() => failure));
      // through the real `Logging`, which decides whether a failure is expected
      const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      onTestFinished(() => {
        debug.mockRestore();
        warn.mockRestore();
      });

      await firstValueFrom(
        service.loadFile(new Entity(`failing-${status}`), "logo"),
      );

      expect(warn).toHaveBeenCalledTimes(reported ? 1 : 0);
    },
  );

  it("should forward any other errors", async () => {
    const error = new HttpErrorResponse({ status: 401 });
    mockHttp.get.mockReturnValue(throwError(() => error));
    const file = { type: "image/png" } as File;

    await expect(
      lastValueFrom(service.uploadFile(file, new Entity("testId"), "testProp")),
    ).rejects.toBe(error);
  });

  it("should throw NotAvailableOffline error for uploadFile if offline (and not make requests)", async () => {
    mockNavigator.onLine = false;

    await expect(
      lastValueFrom(service.uploadFile(null, new Entity("testId"), "testProp")),
    ).rejects.toBeInstanceOf(NotAvailableOfflineError);

    expect(mockHttp.get).not.toHaveBeenCalled();
    expect(mockHttp.put).not.toHaveBeenCalled();
  });

  it("should throw NotAvailableOffline error for removeFile if offline (and not make requests)", async () => {
    mockNavigator.onLine = false;

    await expect(
      lastValueFrom(service.removeFile(new Entity("testId"), "testProp")),
    ).rejects.toBeInstanceOf(NotAvailableOfflineError);

    expect(mockHttp.get).not.toHaveBeenCalled();
    expect(mockHttp.delete).not.toHaveBeenCalled();
  });

  it("should remove a file using the latest rev", () => {
    mockHttp.get.mockReturnValue(of({ _rev: "test_rev" }));
    mockHttp.delete.mockReturnValue(of({ ok: true }));
    const entity = new Entity("testId");

    service.removeFile(entity, "testProp").subscribe();

    expect(mockHttp.get).toHaveBeenCalledWith(
      expect.stringContaining(`${attachmentUrlPrefix}/Entity:testId`),
    );
    expect(mockHttp.delete).toHaveBeenCalledWith(
      expect.stringContaining(
        `${attachmentUrlPrefix}/Entity:testId/testProp?rev=test_rev`,
      ),
    );
  });

  it("should show progress while downloading a file", () => {
    const events = new Subject<HttpEvent<Blob>>();
    vi.spyOn(URL, "createObjectURL");
    vi.spyOn(window, "open");
    mockHttp.get.mockReturnValue(events);

    service.showFile(new Entity("testId"), "testProp");

    expect(mockSnackbar.openFromComponent).toHaveBeenCalled();
    // Code is only executed if observable is subscribed
    const data: any = vi.mocked(mockSnackbar.openFromComponent).mock.lastCall[1]
      .data;
    data.progress.subscribe();

    events.next({ type: HttpEventType.DownloadProgress, loaded: 1, total: 10 });
    expect(dismiss).not.toHaveBeenCalled();

    events.complete();
    expect(dismiss).toHaveBeenCalled();
  });

  it("should show a dialog if the popup couldn't be opened", () => {
    mockHttp.get.mockReturnValue(of({ type: HttpEventType.Response }));
    vi.spyOn(URL, "createObjectURL").mockReturnValue("dataUrl");
    // no return value means popup couldn't be opened
    vi.spyOn(window, "open");

    service.showFile(new Entity("testId"), "testProp");

    expect(mockDialog.open).toHaveBeenCalledWith(ShowFileComponent, {
      data: "dataUrl",
    });
  });

  it("should show warning alert if file download returns 404", () => {
    mockHttp.get.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: HttpStatusCode.NotFound }),
      ),
    );
    const entity = new Entity("testId");
    entity["testProp"] = "missing-file.pdf";

    service.showFile(entity, "testProp");

    expect(mockAlertService.addWarning).toHaveBeenCalledWith(
      expect.stringContaining("not found"),
    );
  });

  it.each([
    [HttpStatusCode.Forbidden, { error: "forbidden" }],
    [HttpStatusCode.Unauthorized, { error: "User is not permitted" }],
  ])(
    "should show a distinct warning alert if file download returns %s (not permitted)",
    (status, body) => {
      // as the HTTP interceptor delivers a failed request to the database
      const failure = toTypedHttpError(
        new HttpErrorResponse({ status, error: body }),
        {
          method: "GET",
          url: `${environment.DB_PROXY_PREFIX}/app-attachments/testId/testProp`,
        },
      );
      mockHttp.get.mockReturnValue(throwError(() => failure));
      const entity = new Entity("testId");
      entity["testProp"] = "some-file.pdf";

      service.showFile(entity, "testProp");

      expect(mockAlertService.addWarning).toHaveBeenCalledWith(
        expect.stringContaining("permission"),
      );
    },
  );

  it("should not let a second subscriber to the progress observable (e.g. the snackbar's AsyncPipe) see an unhandled error", () => {
    const events = new Subject<HttpEvent<Blob>>();
    mockHttp.get.mockReturnValue(events);

    service.showFile(new Entity("testId"), "testProp");

    const data: any = vi.mocked(mockSnackbar.openFromComponent).mock.lastCall[1]
      .data;
    // a second, independent subscription with no error handler of its own,
    // the same shape as the snackbar template's `config.progress | async`
    const secondSubscriberError = vi.fn();
    data.progress.subscribe({ error: secondSubscriberError });

    events.error(new HttpErrorResponse({ status: 0 }));

    expect(secondSubscriberError).not.toHaveBeenCalled();
    // the progress bar has to end as well: swallowing the error means the
    // snackbar is dismissed on completion rather than on an error callback
    expect(dismiss).toHaveBeenCalled();
  });

  it("should not fail if to-be-removed file reference could not be found", () => {
    mockHttp.get.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: HttpStatusCode.NotFound }),
      ),
    );

    return expect(
      firstValueFrom(service.removeFile(new Entity(), "testProp")),
    ).resolves.not.toThrow();
  });

  it("should wait for previous request to finish before starting a new one", async () => {
    vi.useFakeTimers();
    try {
      const firstPut = new BehaviorSubject({ ok: true });
      const secondPut = new BehaviorSubject({ ok: true });
      const thirdPut = new BehaviorSubject({ ok: true });
      const file1 = new File([], "file1.name", { type: "image/png" });
      const file2 = new File([], "file2.name", { type: "image/png" });
      const file3 = new File([], "file3.name", { type: "image/png" });
      const entity = new Entity("testId");
      mockHttp.get
        .mockReturnValueOnce(of({ _rev: "1-rev" }))
        .mockReturnValueOnce(of({ _rev: "2-rev" }))
        .mockReturnValueOnce(of({ _rev: "3-rev" }));
      mockHttp.put
        .mockReturnValueOnce(firstPut)
        .mockReturnValueOnce(secondPut)
        .mockReturnValueOnce(thirdPut);

      let file1Done = false;
      let file2Done = false;
      let file3Done = false;
      service
        .uploadFile(file1, entity, "prop1")
        .subscribe({ complete: () => (file1Done = true) });
      await vi.advanceTimersByTimeAsync(0);
      service
        .uploadFile(file2, entity, "prop2")
        .subscribe({ complete: () => (file2Done = true) });
      await vi.advanceTimersByTimeAsync(0);
      service
        .uploadFile(file3, entity, "prop3")
        .subscribe({ complete: () => (file3Done = true) });
      await vi.advanceTimersByTimeAsync(0);

      expect(firstPut.observed).toBe(true);
      expect(secondPut.observed).toBe(false);
      expect(mockHttp.put).toHaveBeenCalledTimes(1);
      expect(mockHttp.put).toHaveBeenCalledWith(
        expect.stringContaining(
          `${attachmentUrlPrefix}/Entity:testId/prop1?rev=1-rev`,
        ),
        expect.anything(),
        expect.anything(),
      );

      firstPut.complete();
      await vi.advanceTimersByTimeAsync(0);

      expect(file1Done).toBe(true);
      expect(file2Done).toBe(false);
      expect(file3Done).toBe(false);
      expect(secondPut.observed).toBe(true);
      expect(thirdPut.observed).toBe(false);
      expect(mockHttp.put).toHaveBeenCalledTimes(2);
      expect(mockHttp.put).toHaveBeenCalledWith(
        expect.stringContaining(
          `${attachmentUrlPrefix}/Entity:testId/prop2?rev=2-rev`,
        ),
        expect.anything(),
        expect.anything(),
      );

      secondPut.complete();
      await vi.advanceTimersByTimeAsync(0);

      expect(file2Done).toBe(true);
      expect(file3Done).toBe(false);
      expect(thirdPut.observed).toBe(true);
      expect(mockHttp.put).toHaveBeenCalledTimes(3);
      expect(mockHttp.put).toHaveBeenCalledWith(
        expect.stringContaining(
          `${attachmentUrlPrefix}/Entity:testId/prop3?rev=3-rev`,
        ),
        expect.anything(),
        expect.anything(),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("should not repeat a failed file removal when another request is queued", async () => {
    mockHttp.get.mockReturnValue(of({ _rev: "1-rev" }));
    mockHttp.delete.mockReturnValueOnce(throwError(() => failedDbRequest(0)));
    mockHttp.delete.mockReturnValue(of({ ok: true }));

    await expect(
      lastValueFrom(service.removeFile(new Entity("first"), "testProp")),
    ).rejects.toBeInstanceOf(ConnectivityError);
    await lastValueFrom(service.removeFile(new Entity("second"), "testProp"));

    expect(mockHttp.delete.mock.calls.map(([url]) => url)).toEqual([
      `${attachmentUrlPrefix}/Entity:first/testProp?rev=1-rev`,
      `${attachmentUrlPrefix}/Entity:second/testProp?rev=1-rev`,
    ]);
  });

  it("should only sync for an upload once the previous request is done", async () => {
    const previousRequest = new Subject();
    mockHttp.get.mockReturnValue(of({ _rev: "1-rev" }));
    mockHttp.delete.mockReturnValue(previousRequest);
    mockHttp.put.mockReturnValue(of({ type: HttpEventType.Response }));
    const file = new File([], "file.name", { type: "image/png" });

    service.removeFile(new Entity("first"), "testProp").subscribe();
    const upload = lastValueFrom(
      service.uploadFile(file, new Entity("second"), "testProp"),
    );
    expect(mockDb.ensureSynced).not.toHaveBeenCalled();

    previousRequest.next({ ok: true });
    previousRequest.complete();
    await upload;

    expect(mockDb.ensureSynced).toHaveBeenCalledTimes(1);
    expect(mockHttp.put).toHaveBeenCalledTimes(1);
  });

  it("should share one sync between all file cleanups that are waiting in the queue", async () => {
    mockServer(false);
    const ids = ["a", "b", "c", "d"];

    const results = await Promise.all(
      ids.map((id) => lastValueFrom(service.removeAllFiles(new Entity(id)))),
    );

    expect(results).toEqual(["deleted", "deleted", "deleted", "deleted"]);
    // the first cleanup starts right away, the others wait for it and share the next sync
    expect(mockDb.ensureSynced).toHaveBeenCalledTimes(2);
    expect(mockHttp.delete.mock.calls.map(([url]) => url)).toEqual(
      ids.map((id) => `${attachmentUrlPrefix}/Entity:${id}?rev=test_rev`),
    );
  });

  it("should sync again for a file cleanup that is queued while a sync is already running", async () => {
    mockServer(false);
    let finishSync!: () => void;
    mockDb.ensureSynced.mockReturnValueOnce(
      new Promise<void>((resolve) => (finishSync = resolve)),
    );

    const first = lastValueFrom(service.removeAllFiles(new Entity("first")));
    expect(mockDb.ensureSynced).toHaveBeenCalledTimes(1);
    const second = lastValueFrom(service.removeAllFiles(new Entity("second")));
    finishSync();
    await Promise.all([first, second]);

    expect(mockDb.ensureSynced).toHaveBeenCalledTimes(2);
  });

  it("should not repeat a failed sync for the file cleanups that were waiting for it", async () => {
    mockServer(false);
    const previousRequest = new Subject();
    mockHttp.delete.mockReturnValueOnce(previousRequest);
    const syncError = new SyncFailedError(new Error("sync failed"));
    mockDb.ensureSynced.mockRejectedValueOnce(syncError);

    service.removeFile(new Entity("x"), "testProp").subscribe();
    const waiting = Promise.allSettled([
      lastValueFrom(service.removeAllFiles(new Entity("first"))),
      lastValueFrom(service.removeAllFiles(new Entity("second"))),
    ]);
    previousRequest.next({ ok: true });
    previousRequest.complete();

    expect(await waiting).toEqual([
      { status: "rejected", reason: syncError },
      { status: "rejected", reason: syncError },
    ]);
    expect(mockDb.ensureSynced).toHaveBeenCalledTimes(1);
    expect(mockHttp.delete).toHaveBeenCalledTimes(1);

    await lastValueFrom(service.removeAllFiles(new Entity("later")));
    expect(mockDb.ensureSynced).toHaveBeenCalledTimes(2);
  });

  it("should keep the files of a record that was restored on this device but not synced yet", async () => {
    mockServer(false);
    mockDb.get.mockResolvedValue({ _id: "Entity:testId" });

    const result = await lastValueFrom(
      service.removeAllFiles(new Entity("testId")),
    );

    expect(result).toBe("kept");
    expect(mockDb.get).toHaveBeenCalledWith("Entity:testId", {}, true);
    expect(mockHttp.delete).not.toHaveBeenCalled();
  });

  it("should only request a file once per session", async () => {
    mockHttp.get.mockReturnValue(of(new Blob([])));
    const entity = new Entity();
    entity["file"] = "file.name";

    const first = await firstValueFrom(service.loadFile(entity, "file"));

    expect(mockHttp.get).toHaveBeenCalled();

    mockHttp.get.mockClear();
    const second = await firstValueFrom(service.loadFile(entity, "file"));

    expect(first).toEqual(second);
    expect(mockHttp.get).not.toHaveBeenCalled();

    URL.revokeObjectURL(second as string);
  });

  it("should cache uploaded files", () => {
    const file = new File([], "file.name", { type: "image/png" });
    const entity = new Entity("testId");
    mockHttp.get.mockReturnValue(of({ _rev: "1-rev" }));
    mockHttp.put.mockReturnValue(of({ type: HttpEventType.Response }));
    service.uploadFile(file, entity, "testProp").subscribe();
    mockHttp.get.mockClear();

    service.loadFile(entity, "testProp").subscribe();

    expect(mockHttp.get).not.toHaveBeenCalled();
  });

  it("should return empty blob on error (without throwErrors flag)", async () => {
    mockHttp.get.mockReturnValue(
      of({}).pipe(
        map(() => {
          throw new Error("test");
        }),
      ),
    );
    const entity = new Entity();
    entity["file"] = "file.name";

    const value: SafeUrl = await firstValueFrom(
      service.loadFile(entity, "file"),
    );

    expect(value).toEqual("");
  });

  it("should end without a value or error for loadFile subscribers of a failed upload", async () => {
    const db: any = TestBed.inject(DatabaseResolverService).getDatabase();
    db.ensureSynced.mockRejectedValue(new Error("sync failed"));
    const entity = new Entity("failedUpload");
    const subscriber = { next: vi.fn(), error: vi.fn(), complete: vi.fn() };

    service
      .uploadFile({ name: "a.png" } as File, entity, "testProp")
      .subscribe({ error: () => {} });
    service.loadFile(entity, "testProp").subscribe(subscriber);
    await new Promise((resolve) => setTimeout(resolve));

    expect(subscriber.next).not.toHaveBeenCalled();
    expect(subscriber.error).not.toHaveBeenCalled();
    expect(subscriber.complete).toHaveBeenCalled();
  });

  it.each([
    ["the sync before it", "sync"],
    ["the upload request", "put"],
  ])(
    "should load the stored file once an upload failed in %s, without uploading again",
    async (_, failingStep) => {
      const db: any = TestBed.inject(DatabaseResolverService).getDatabase();
      if (failingStep === "sync") {
        db.ensureSynced.mockRejectedValue(new Error("sync failed"));
      }
      mockHttp.put.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );
      mockHttp.get.mockImplementation((url: string) =>
        url.endsWith("/testProp")
          ? of(new Blob(["stored"]))
          : of({ _id: "x", _rev: "1" }),
      );
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:stored");
      const entity = new Entity("failedUpload");

      // nothing loads the file while the upload runs
      service
        .uploadFile({ name: "new.png" } as File, entity, "testProp")
        .subscribe({ error: () => {} });
      await new Promise((resolve) => setTimeout(resolve));
      const uploadRequests = mockHttp.put.mock.calls.length;

      const loaded = await firstValueFrom(
        service.loadFile(entity, "testProp"),
        { defaultValue: undefined },
      );

      expect(loaded).toBe("blob:stored");
      expect(mockHttp.put).toHaveBeenCalledTimes(uploadRequests);
    },
  );

  it("should keep the cache entry of a newer upload when an older one fails", async () => {
    const db: any = TestBed.inject(DatabaseResolverService).getDatabase();
    let failFirstSync: (err: Error) => void;
    db.ensureSynced.mockReturnValueOnce(
      new Promise<void>((_, reject) => (failFirstSync = reject)),
    );
    db.ensureSynced.mockResolvedValue(undefined);
    mockHttp.get.mockReturnValue(of({ _id: "x", _rev: "1" }));
    mockHttp.put.mockReturnValue(of({ type: HttpEventType.Response }));
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:new");
    const entity = new Entity("twoUploads");

    service
      .uploadFile({ name: "a.png" } as File, entity, "testProp")
      .subscribe({ error: () => {} });
    // subscribes to the cache entry of the first upload
    service.loadFile(entity, "testProp").subscribe(() => {});
    service
      .uploadFile({ name: "b.png" } as File, entity, "testProp")
      .subscribe({ error: () => {} });
    failFirstSync(new Error("sync failed"));
    await new Promise((resolve) => setTimeout(resolve));
    service.loadFile(entity, "testProp").subscribe(() => {});

    expect(
      mockHttp.get.mock.calls.some(([url]) =>
        url.endsWith("twoUploads/testProp"),
      ),
    ).toBe(false);
  });
});

describe("FileModule", () => {
  it("starts the cleanup of files of deleted records at app start", () => {
    const startFileCleanup = vi.fn();
    TestBed.configureTestingModule({
      imports: [FileModule],
      providers: [
        ComponentRegistry,
        { provide: FileService, useValue: { startFileCleanup } },
      ],
    });

    // creating the injector runs the app initializers
    TestBed.inject(FileService);

    expect(startFileCleanup).toHaveBeenCalledTimes(1);
  });
});
