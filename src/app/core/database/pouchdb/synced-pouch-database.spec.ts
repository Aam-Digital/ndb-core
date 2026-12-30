import { TestBed } from "@angular/core/testing";
import type { Mock } from "vitest";

import { PouchDatabase } from "./pouch-database";
import {
  LoginStateSubject,
  SyncStateSubject,
} from "../../session/session-type";
import { LoginState } from "../../session/session-states/login-state.enum";
import { Subject } from "rxjs";
import { SyncState } from "../../session/session-states/sync-state.enum";
import { SyncedPouchDatabase, SyncFailedError } from "./synced-pouch-database";
import { NotAvailableOfflineError } from "../../session/not-available-offline.error";
import { MemoryPouchDatabase } from "./memory-pouch-database";
import { RefusedRecordsStore } from "../refused-records.store";
import { Logging } from "../../logging/logging.service";
import { isKnownMultiTabDatabaseCorruption } from "./pouchdb-corruption-recovery.service";

/** Let the database refuse changes of the given docs, like the server does without permissions. */
function mockRefusedDocs(db: PouchDB.Database, getRefusedIds: () => string[]) {
  const writeDocs = db.bulkDocs.bind(db);
  vi.spyOn(db, "bulkDocs").mockImplementation((async (
    { docs, ...request }: { docs: { _id: string }[] },
    options: PouchDB.Core.BulkDocsOptions,
  ) => {
    const refusedIds = getRefusedIds();
    const accepted = docs.filter((doc) => !refusedIds.includes(doc._id));
    await writeDocs({ ...request, docs: accepted }, options);
    return docs
      .filter((doc) => refusedIds.includes(doc._id))
      .map((doc) => ({ id: doc._id, error: true, name: "forbidden" }));
  }) as any);
}

describe("SyncedPouchDatabase", () => {
  let service: SyncedPouchDatabase;

  let mockAuthService: any;
  let mockNavigator;
  let mockSyncStateSubject: SyncStateSubject;
  let loginState: LoginStateSubject;
  let mockAlertService: { addDanger: Mock };
  let mockCorruptionRecovery: { handleKnownMultiTabCorruption: Mock };

  beforeEach(() => {
    mockAuthService = {
      login: vi.fn(),
      addAuthHeader: vi.fn(),
    };
    mockNavigator = { onLine: true };
    mockSyncStateSubject = new SyncStateSubject();
    loginState = new LoginStateSubject();
    mockAlertService = {
      addDanger: vi.fn(),
    };
    mockCorruptionRecovery = {
      handleKnownMultiTabCorruption: vi.fn((err) =>
        isKnownMultiTabDatabaseCorruption(err),
      ),
    };

    service = new SyncedPouchDatabase(
      "unit-test-db",
      mockAuthService,
      mockSyncStateSubject,
      mockNavigator,
      loginState,
      undefined,
      mockAlertService as any,
    );
  });

  /**
   * ensure the interval for sync is stopped at end of test to avoid errors.
   * Somehow this does not work in afterEach().
   */
  async function stopPeriodicTimer() {
    service.liveSyncEnabled = false;
    await vi.advanceTimersByTimeAsync(service.SYNC_INTERVAL + 500);
  }

  /**
   * Create a mock sync handler that mimics PouchDB's sync return value
   * (a thenable event emitter).
   */
  function mockSyncHandler(result: any = {}, shouldReject = false): any {
    const handler = {
      on: vi.fn().mockReturnThis(),
      cancel: vi.fn(),
      then(onFulfilled, onRejected) {
        const promise = shouldReject
          ? Promise.reject(result)
          : Promise.resolve(result);
        return promise.then(onFulfilled, onRejected);
      },
      catch(onRejected) {
        return this.then(undefined, onRejected);
      },
    };
    return handler;
  }

  /**
   * Set up a mocked db and localDb for tests and override the TestBed service provider.
   */
  function mockPouchDatabaseService(): {
    mockLocalDb: any;
    db: PouchDatabase;
  } {
    mockSyncStateSubject.next(SyncState.UNSYNCED);
    const mockLocalDb = {
      sync: vi.fn().mockReturnValue(mockSyncHandler()),
      info: vi.fn().mockResolvedValue({ doc_count: 5 }),
    };

    const db = service;
    vi.spyOn(db, "getPouchDB").mockReturnValue(mockLocalDb as any);
    vi.spyOn(db, "getPouchDBOnceReady").mockResolvedValue(mockLocalDb as any);
    return { mockLocalDb, db };
  }

  it("should restart the sync if it fails at one point", async () => {
    vi.useFakeTimers();
    try {
      const { mockLocalDb } = mockPouchDatabaseService();

      loginState.next(LoginState.LOGGED_IN);

      await vi.advanceTimersByTimeAsync(1000);
      expect(mockLocalDb.sync).toHaveBeenCalled();

      mockLocalDb.sync.mockClear();
      mockLocalDb.sync.mockReturnValue(
        mockSyncHandler("sync request server error", true),
      );
      await vi.advanceTimersByTimeAsync(service.SYNC_INTERVAL);
      expect(mockLocalDb.sync).toHaveBeenCalled();
      // expect no errors thrown in service

      // continue sync intervals
      mockLocalDb.sync.mockClear();
      mockLocalDb.sync.mockReturnValue(mockSyncHandler());
      await vi.advanceTimersByTimeAsync(service.SYNC_INTERVAL);
      expect(mockLocalDb.sync).toHaveBeenCalled();

      await stopPeriodicTimer();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should sync immediately when local db has changes", async () => {
    vi.useFakeTimers();
    try {
      const { mockLocalDb, db } = mockPouchDatabaseService();
      const mockChanges = new Subject();
      vi.spyOn(db, "changes").mockReturnValue(mockChanges);

      loginState.next(LoginState.LOGGED_IN);

      service.liveSync();

      await vi.advanceTimersByTimeAsync(1000);
      expect(mockLocalDb.sync).toHaveBeenCalled();
      mockLocalDb.sync.mockClear();
      expect(mockLocalDb.sync).not.toHaveBeenCalled();

      // simulate local doc written
      mockChanges.next({});
      await vi.advanceTimersByTimeAsync(500); // sync has a short debounce time
      expect(mockLocalDb.sync).toHaveBeenCalled();

      await stopPeriodicTimer();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should skip sync calls when offline", async () => {
    vi.useFakeTimers();
    try {
      const { mockLocalDb } = mockPouchDatabaseService();

      mockNavigator.onLine = false;

      service.liveSync();

      await vi.advanceTimersByTimeAsync(1000);
      expect(mockLocalDb.sync).not.toHaveBeenCalled();

      mockNavigator.onLine = true;
      await vi.advanceTimersByTimeAsync(service.SYNC_INTERVAL);
      expect(mockLocalDb.sync).toHaveBeenCalled();

      await stopPeriodicTimer();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should report a broken local database during sync as a sync failure, not as a document write error", async () => {
    vi.spyOn(Logging, "warn").mockImplementation(() => undefined);
    const { mockLocalDb } = mockPouchDatabaseService();
    mockLocalDb.sync.mockReturnValue(
      mockSyncHandler(
        Object.assign(
          new Error(
            "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing.",
          ),
          { name: "InvalidStateError" },
        ),
        true,
      ),
    );

    await expect(service.sync()).rejects.toBeTruthy();

    expect(Logging.warn).toHaveBeenCalledWith(
      "sync failed",
      expect.anything(),
      expect.anything(),
    );
    expect(Logging.warn).not.toHaveBeenCalledWith(
      expect.stringContaining("document write error"),
      expect.anything(),
      expect.anything(),
    );
  });

  it("should not show fallback popup for known multi-tab IndexedDB sync errors", async () => {
    const { mockLocalDb } = mockPouchDatabaseService();
    mockLocalDb.sync.mockReturnValue(
      mockSyncHandler(
        new Error(
          "Database has a global failure ConstraintError: Unable to add key to index 'seq': at least one key does not satisfy the uniqueness requirements.",
        ),
        true,
      ),
    );

    await expect(service.sync()).rejects.toBeTruthy();
    await expect(service.sync()).rejects.toBeTruthy();

    expect(mockAlertService.addDanger).not.toHaveBeenCalled();
  });

  it("should use configured recovery callback for known multi-tab sync errors", async () => {
    const serviceWithCallback = new SyncedPouchDatabase(
      "unit-test-db",
      mockAuthService,
      mockSyncStateSubject,
      mockNavigator,
      loginState,
      undefined,
      mockAlertService as any,
      mockCorruptionRecovery as any,
    );

    const mockLocalDb = {
      sync: vi
        .fn()
        .mockReturnValue(
          mockSyncHandler(
            new Error(
              "Database has a global failure ConstraintError: Unable to add key to index 'seq': at least one key does not satisfy the uniqueness requirements.",
            ),
            true,
          ),
        ),
      info: vi.fn().mockResolvedValue({ doc_count: 5 }),
    };
    vi.spyOn(serviceWithCallback, "getPouchDB").mockReturnValue(
      mockLocalDb as any,
    );
    vi.spyOn(serviceWithCallback, "getPouchDBOnceReady").mockResolvedValue(
      mockLocalDb as any,
    );

    await expect(serviceWithCallback.sync()).rejects.toBeTruthy();

    expect(
      mockCorruptionRecovery.handleKnownMultiTabCorruption,
    ).toHaveBeenCalledTimes(1);
    expect(mockAlertService.addDanger).not.toHaveBeenCalled();
  });

  it("should use configured recovery callback for known multi-tab put errors", async () => {
    const serviceWithCallback = new SyncedPouchDatabase(
      "unit-test-db",
      mockAuthService,
      mockSyncStateSubject,
      mockNavigator,
      loginState,
      undefined,
      mockAlertService as any,
      mockCorruptionRecovery as any,
    );

    vi.spyOn(
      serviceWithCallback as any,
      "getPouchDBOnceReady",
    ).mockResolvedValue({
      put: vi
        .fn()
        .mockRejectedValue(
          new Error(
            "Database has a global failure ConstraintError: Unable to add key to index 'seq': at least one key does not satisfy the uniqueness requirements.",
          ),
        ),
    } as any);

    await expect(
      serviceWithCallback.put({ _id: "Child:1" }),
    ).rejects.toBeTruthy();
    expect(
      mockCorruptionRecovery.handleKnownMultiTabCorruption,
    ).toHaveBeenCalledTimes(1);
  });

  it("should use configured recovery callback for known multi-tab query errors", async () => {
    const serviceWithCallback = new SyncedPouchDatabase(
      "unit-test-db",
      mockAuthService,
      mockSyncStateSubject,
      mockNavigator,
      loginState,
      undefined,
      mockAlertService as any,
      mockCorruptionRecovery as any,
    );

    vi.spyOn(
      serviceWithCallback as any,
      "getPouchDBOnceReady",
    ).mockResolvedValue({
      query: vi
        .fn()
        .mockRejectedValue(
          new Error(
            "Database has a global failure ConstraintError: Unable to add key to index 'seq': at least one key does not satisfy the uniqueness requirements.",
          ),
        ),
    } as any);

    await expect(
      serviceWithCallback.query("index/byField", {}),
    ).rejects.toBeTruthy();
    expect(
      mockCorruptionRecovery.handleKnownMultiTabCorruption,
    ).toHaveBeenCalledTimes(1);
  });

  it("should not start additional syncs while a previous sync is still running", async () => {
    vi.useFakeTimers();
    try {
      const LONG_SYNC_TIME = 100000;

      const { mockLocalDb } = mockPouchDatabaseService();
      mockLocalDb.sync.mockImplementation(() => {
        const handler = mockSyncHandler();
        handler.then = (onFulfilled, onRejected) => {
          const promise = new Promise((r) => setTimeout(r, LONG_SYNC_TIME));
          return promise.then(onFulfilled, onRejected);
        };
        return handler;
      });

      service.liveSync();

      await vi.advanceTimersByTimeAsync(service.SYNC_INTERVAL);
      expect(mockLocalDb.sync).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(service.SYNC_INTERVAL);
      expect(mockLocalDb.sync).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(LONG_SYNC_TIME);
      expect(mockLocalDb.sync).toHaveBeenCalledTimes(2);

      // stop periodic timer:
      service.liveSyncEnabled = false;
      await vi.advanceTimersByTimeAsync(LONG_SYNC_TIME);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should fail a stalled sync (not complete it) and keep retrying", async () => {
    vi.useFakeTimers();
    try {
      const { mockLocalDb } = mockPouchDatabaseService();
      // a push that stalls: the thenable never settles on its own and only
      // resolves when cancel() is called - as PouchDB's replication does.
      mockLocalDb.sync.mockImplementation(() => {
        let resolve: (v: any) => void;
        return {
          on: vi.fn().mockReturnThis(),
          cancel: vi.fn(() => resolve?.({})),
          then: (onFulfilled: any, onRejected: any) =>
            new Promise((r) => (resolve = r)).then(onFulfilled, onRejected),
        };
      });
      const states: SyncState[] = [];
      service.localSyncState.subscribe((s) => states.push(s));

      loginState.next(LoginState.LOGGED_IN);
      await vi.advanceTimersByTimeAsync(1000);
      expect(mockLocalDb.sync).toHaveBeenCalledTimes(1); // first sync starts, then stalls

      await vi.advanceTimersByTimeAsync(
        service.SYNC_STALL_TIMEOUT + service.SYNC_INTERVAL,
      );

      // the stalled sync is reported FAILED (not COMPLETED, which would falsely
      // record a successful sync) and liveSync retries so offline edits still upload
      expect(states).toContain(SyncState.FAILED);
      expect(states).not.toContain(SyncState.COMPLETED);
      expect(mockLocalDb.sync.mock.calls.length).toBeGreaterThan(1);

      await stopPeriodicTimer();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should trigger one full sync run without checkpoints", async () => {
    const syncSpy = vi.spyOn(service, "sync").mockResolvedValue({} as any);

    await service.resetSync();

    expect(syncSpy).toHaveBeenCalledWith({ checkpoint: false });
  });

  it("ensureSynced should throw NotAvailableOfflineError when offline", async () => {
    vi.spyOn(service, "sync").mockResolvedValue({} as any);
    mockNavigator.onLine = false;

    await expect(service.ensureSynced()).rejects.toThrowError(
      NotAvailableOfflineError,
    );
  });

  it("ensureSynced should call sync when online", async () => {
    const syncSpy = vi.spyOn(service, "sync").mockImplementation(async () => {
      service["syncState"].next(SyncState.COMPLETED);
      return {} as any;
    });
    mockNavigator.onLine = true;

    await service.ensureSynced();

    expect(syncSpy).toHaveBeenCalled();
  });

  it("ensureSynced should throw a SyncFailedError when the sync fails (already logged by the sync)", async () => {
    const failure = new Error("sync failed");
    vi.spyOn(service, "sync").mockRejectedValue(failure);
    mockNavigator.onLine = true;

    const result = service.ensureSynced();

    await expect(result).rejects.toBeInstanceOf(SyncFailedError);
    await expect(result).rejects.toMatchObject({ cause: failure });
  });

  it("should log a failure of the local database before syncing, as ensureSynced callers rely on", async () => {
    const { mockLocalDb } = mockPouchDatabaseService();
    const failure = new Error("local database broken");
    mockLocalDb.info.mockRejectedValue(failure);
    const warn = vi.spyOn(Logging, "warn").mockImplementation(() => {});

    await expect(service.sync()).rejects.toBe(failure);

    expect(warn).toHaveBeenCalledWith(
      "sync failed",
      expect.anything(),
      failure,
    );
    warn.mockRestore();
  });

  it("ensureSynced should throw NotAvailableOfflineError when sync ends UNSYNCED", async () => {
    const syncSpy = vi.spyOn(service, "sync").mockImplementation(async () => {
      service["syncState"].next(SyncState.UNSYNCED);
      return {} as any;
    });
    mockNavigator.onLine = true;

    await expect(service.ensureSynced()).rejects.toThrowError(
      NotAvailableOfflineError,
    );
    expect(syncSpy).toHaveBeenCalled();
  });

  it("reports the docs the server denied during one sync in a single warning", async () => {
    const { mockLocalDb } = mockPouchDatabaseService();
    const handler = mockSyncHandler();
    handler.on.mockImplementation((event: string, listener) => {
      if (event === "denied") {
        for (const id of ["Note:1", "Note:2", "Child:3"]) {
          listener({ direction: "push", doc: { id, name: "forbidden" } });
        }
      }
      return handler;
    });
    mockLocalDb.sync.mockReturnValue(handler);
    const warnSpy = vi.spyOn(Logging, "warn").mockImplementation(() => {});
    warnSpy.mockClear();

    await service.sync();

    expect(warnSpy).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("denied"),
      expect.objectContaining({
        denied: 3,
        errors: ["forbidden"],
        entityTypes: ["Note", "Child"],
      }),
    );
    expect(JSON.stringify(warnSpy.mock.calls)).not.toContain("Note:1");
  });

  describe("records refused by the server", () => {
    const DB_NAME = "refused-records-test-db";
    let store: RefusedRecordsStore;
    let localDb: PouchDB.Database;
    let remoteDb: PouchDB.Database;
    let refusedByServer: string[];

    function createMemoryDb(name: string): PouchDB.Database {
      const db = new MemoryPouchDatabase(name, new SyncStateSubject());
      db.init();
      return db.getPouchDB();
    }

    beforeEach(async () => {
      vi.spyOn(Logging, "warn").mockImplementation(() => {});
      store = TestBed.inject(RefusedRecordsStore);
      store.load(DB_NAME);
      service = new SyncedPouchDatabase(
        DB_NAME,
        mockAuthService,
        mockSyncStateSubject,
        mockNavigator,
        loginState,
        undefined,
        undefined,
        undefined,
        store,
      );

      localDb = createMemoryDb(DB_NAME);
      remoteDb = createMemoryDb(DB_NAME + "-remote");
      service["pouchDB"] = localDb;
      vi.spyOn(service, "getPouchDBOnceReady").mockResolvedValue(localDb);
      vi.spyOn(service["remoteDatabase"], "getPouchDB").mockReturnValue(
        remoteDb,
      );
      vi.spyOn(
        service["remoteDatabase"],
        "collectAndClearLostPermissions",
      ).mockReturnValue([]);

      refusedByServer = [];
      mockRefusedDocs(remoteDb, () => refusedByServer);
    });

    afterEach(async () => {
      store.clear();
      await localDb.destroy();
      await remoteDb.destroy();
    });

    it("remembers them until the server accepts them or they are deleted", async () => {
      store.add(["Note:lost-with-earlier-local-db"]);
      await service.sync();
      expect(store.ids()).toEqual([]);

      await localDb.bulkDocs([{ _id: "Note:1" }, { _id: "Note:2" }]);
      refusedByServer = ["Note:1", "Note:2"];
      await service.sync();
      expect(store.ids()).toEqual(["Note:1", "Note:2"]);
      expect(store.hasUnseen()).toBe(true);

      await service.sync();
      store.load(DB_NAME);
      expect(store.ids()).toEqual(["Note:1", "Note:2"]);
      expect(store.hasUnseen()).toBe(false);

      refusedByServer = ["Note:2"];
      const accepted = await localDb.get("Note:1");
      await localDb.put({ ...accepted, fixed: true });
      await localDb.remove(await localDb.get("Note:2"));
      await service.sync();
      expect(store.ids()).toEqual([]);
      expect(store.hasUnseen()).toBe(false);
    });

    it("finds records refused before this was tracked with a full re-sync", async () => {
      await localDb.put({ _id: "Note:1" });
      refusedByServer = ["Note:1"];
      await service.sync();
      store.clear();

      await service.resetSync();

      expect(store.ids()).toEqual(["Note:1"]);
    });

    it("does not purge a refused change if the server reports that the user may not read the record", async () => {
      await localDb.bulkDocs([
        { _id: "Note:accepted" },
        { _id: "Note:edited" },
      ] as any[]);
      await service.sync();

      const { _rev } = await localDb.get("Note:edited");
      await localDb.bulkDocs([
        { _id: "Note:edited", _rev, subject: "changed" },
        { _id: "Note:new" },
      ] as any[]);
      refusedByServer = ["Note:edited", "Note:new"];
      vi.spyOn(
        service["remoteDatabase"],
        "collectAndClearLostPermissions",
      ).mockReturnValue(["Note:accepted", "Note:edited", "Note:new"]);
      const purgeSpy = vi.spyOn(service, "purge").mockResolvedValue(true);

      await service.sync();

      expect(purgeSpy.mock.calls).toEqual([["Note:accepted"]]);
      expect(store.ids()).toEqual(["Note:edited", "Note:new"]);
    });

    it("keeps what another tab stored about refused records meanwhile", async () => {
      const otherTab = TestBed.runInInjectionContext(
        () => new RefusedRecordsStore(),
      );
      store.add(["Note:accepted-in-other-tab"]);
      otherTab.load(DB_NAME);
      otherTab.remove(["Note:accepted-in-other-tab"]);
      otherTab.add(["Note:refused-in-other-tab"]);

      await localDb.put({ _id: "Note:1" });
      refusedByServer = ["Note:1"];
      await service.sync();

      store.load(DB_NAME);
      expect(store.ids()).toEqual(["Note:refused-in-other-tab", "Note:1"]);
    });

    it("completes the sync and shows the refused records even if they cannot be stored", async () => {
      const setItem = vi
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation((key) => {
          if (key.startsWith("REFUSED_RECORDS_")) {
            throw new Error("QuotaExceededError");
          }
        });
      await localDb.put({ _id: "Note:1" });
      refusedByServer = ["Note:1"];

      await service.sync();
      setItem.mockRestore();

      expect(store.ids()).toEqual(["Note:1"]);
    });

    it("shows what another tab stored after a sync without any changes", async () => {
      await localDb.put({ _id: "Note:1" });
      await service.sync();
      const otherTab = TestBed.runInInjectionContext(
        () => new RefusedRecordsStore(),
      );
      otherTab.load(DB_NAME);
      otherTab.add(["Note:refused-in-other-tab"]);

      await service.sync();

      expect(store.ids()).toEqual(["Note:refused-in-other-tab"]);
    });
  });

  describe("destroy", () => {
    const LAST_SYNC_KEY = "LAST_SYNC_unit-test-db";

    afterEach(() => localStorage.removeItem(LAST_SYNC_KEY));

    it.each([
      { scenario: "local db deleted", destroyFails: false, forgotten: true },
      { scenario: "deletion failed", destroyFails: true, forgotten: false },
    ])(
      "forgets the last completed sync only once the local db is deleted: $scenario",
      async ({ destroyFails, forgotten }) => {
        service["pouchDB"] = {
          name: "unit-test-db",
          destroy: destroyFails
            ? vi.fn().mockRejectedValue(new Error("deletion failed"))
            : vi.fn().mockResolvedValue({ ok: true }),
        } as any;
        localStorage.setItem(LAST_SYNC_KEY, "2026-11-01T10:00:00Z");

        await service.destroy().catch(() => undefined);

        expect(localStorage.getItem(LAST_SYNC_KEY)).toBe(
          forgotten ? null : "2026-11-01T10:00:00Z",
        );
      },
    );
  });

  describe("purgeDocsWithLostPermissions", () => {
    let purgeSpy: Mock;
    let warnSpy: Mock;

    /** the reported ids that the server sends along the `_changes` response */
    function mockLostPermissions(ids: string[]) {
      vi.spyOn(
        service["remoteDatabase"],
        "collectAndClearLostPermissions",
      ).mockReturnValue(ids);
    }

    function warnedMessages(): string[] {
      return warnSpy.mock.calls.map(([message]) => message);
    }

    beforeEach(() => {
      warnSpy = vi
        .spyOn(Logging, "warn")
        .mockImplementation(() => {}) as unknown as Mock;
      // spying on an already-spied method returns the existing mock,
      // which would still hold the calls recorded by the previous test
      warnSpy.mockClear();

      const mockLocalDb = {
        name: "unit-test-db",
        sync: vi.fn().mockReturnValue(mockSyncHandler()),
        info: vi.fn().mockResolvedValue({ doc_count: 5 }),
      };
      service["pouchDB"] = mockLocalDb as any;
      vi.spyOn(service, "getPouchDB").mockReturnValue(mockLocalDb as any);
      vi.spyOn(service, "getPouchDBOnceReady").mockResolvedValue(
        mockLocalDb as any,
      );
      purgeSpy = vi.spyOn(service, "purge").mockResolvedValue(true);
      vi.spyOn(service, "findUnsentIds").mockResolvedValue([]);
    });

    it("should purge local docs reported in lostPermissions after sync", async () => {
      mockLostPermissions(["Child:1", "School:2"]);

      await service.sync();

      expect(purgeSpy).toHaveBeenCalledWith("Child:1");
      expect(purgeSpy).toHaveBeenCalledWith("School:2");
    });

    it("should not purge anything if no permissions were lost", async () => {
      mockLostPermissions([]);

      await service.sync();

      expect(purgeSpy).not.toHaveBeenCalled();
    });

    it("should skip gracefully if purge returns false (doc not found locally)", async () => {
      purgeSpy.mockResolvedValue(false);
      mockLostPermissions(["Child:missing"]);

      await expect(service.sync()).resolves.not.toThrow();
    });

    it("should continue purging remaining docs if one fails", async () => {
      purgeSpy.mockImplementation((id: string) =>
        id === "Child:1"
          ? Promise.reject(new Error("unexpected"))
          : Promise.resolve(true),
      );
      mockLostPermissions(["Child:1", "School:2"]);

      await service.sync();

      expect(purgeSpy).toHaveBeenCalledWith("Child:1");
      expect(purgeSpy).toHaveBeenCalledWith("School:2");
    });

    it("should purge the reported docs with the next sync if they could not be checked for unsent changes", async () => {
      service["remoteDatabase"]["pendingLostPermissions"] = ["Child:1"];
      vi.spyOn(service, "findUnsentIds").mockRejectedValueOnce(
        new Error("connection lost"),
      );

      await service.sync();
      expect(purgeSpy).not.toHaveBeenCalled();

      await service.sync();
      expect(purgeSpy).toHaveBeenCalledExactlyOnceWith("Child:1");
    });

    it("should not warn if none of the reported docs exist locally", async () => {
      // the server reports every doc the user may not read, not only docs this
      // client actually holds - so this is the normal case and no data is lost
      purgeSpy.mockResolvedValue(false);
      mockLostPermissions(["Child:1", "School:2", "Note:3"]);

      await service.sync();

      expect(warnedMessages()).toEqual([]);
    });

    it("should log the number of docs actually purged, not the number reported, without reporting it", async () => {
      const debugSpy = vi
        .spyOn(Logging, "debug")
        .mockImplementation(() => {}) as unknown as Mock;
      debugSpy.mockClear();
      purgeSpy.mockImplementation(async (id: string) => id === "Child:1");
      mockLostPermissions(["Child:1", "School:2", "Note:3"]);

      await service.sync();

      expect(debugSpy).toHaveBeenCalledWith(
        expect.stringContaining("purged local docs"),
        expect.objectContaining({
          purged: 1,
          notPresentLocally: 2,
          failed: 0,
          reportedByServer: 3,
          sampleIds: ["Child:1"],
        }),
      );
      expect(warnedMessages()).toEqual([]);
    });

    it("should report failed purges as a single, separate warning", async () => {
      const error = new Error("unexpected");
      purgeSpy.mockRejectedValue(error);
      mockLostPermissions(["Child:1", "School:2", "Note:3"]);

      await service.sync();

      expect(warnSpy).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining("failed to purge local docs"),
        expect.objectContaining({ purged: 0, failed: 3, reportedByServer: 3 }),
        error,
      );
    });

    it("should not try to purge on the legacy idb adapter, which does not implement purge", async () => {
      service.adapter = "idb";
      mockLostPermissions(["Child:1", "School:2"]);

      await service.sync();

      expect(purgeSpy).not.toHaveBeenCalled();
      expect(warnedMessages()).toEqual([]);
    });

    it("should skip purge and lost-permission tracking on first sync", async () => {
      const firstSyncDb = {
        sync: vi.fn().mockReturnValue(mockSyncHandler()),
        info: vi.fn().mockResolvedValue({ doc_count: 0 }),
      };
      vi.spyOn(service, "getPouchDB").mockReturnValue(firstSyncDb as any);
      vi.spyOn(service, "getPouchDBOnceReady").mockResolvedValue(
        firstSyncDb as any,
      );
      const collectSpy = vi.spyOn(
        service["remoteDatabase"],
        "collectAndClearLostPermissions",
      );

      await service.sync();

      expect(purgeSpy).not.toHaveBeenCalled();
      expect(collectSpy).not.toHaveBeenCalled();
      // tracking should be re-enabled for subsequent syncs
      expect(service["remoteDatabase"].trackLostPermissions).toBe(true);
    });
  });
});
