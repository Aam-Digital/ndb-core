import { TestBed } from "@angular/core/testing";

import { DatabaseResolverService } from "./database-resolver.service";
import { SessionInfo } from "../session/auth/session-info";
import { MemoryPouchDatabase } from "./pouchdb/memory-pouch-database";
import { RemotePouchDatabase } from "./pouchdb/remote-pouch-database";
import { DatabaseFactoryService } from "./database-factory.service";
import { SessionType, SyncStateSubject } from "../session/session-type";
import {
  IndexeddbMigrationService,
  DbConfig,
} from "./indexeddb-migration.service";
import { environment } from "../../../environments/environment";
import {
  LOCAL_STORAGE_TOKEN,
  NAVIGATOR_TOKEN,
  WINDOW_TOKEN,
} from "#src/app/utils/di-tokens";
import { LAST_SYNC_KEY_PREFIX } from "#src/bootstrap-reset";
import { AlertService } from "../alerts/alert.service";
import { Logging } from "../logging/logging.service";
import { Entity } from "../entity/model/entity";
import { entityRegistry } from "../entity/database-entity.decorator";

describe("DatabaseResolverService", () => {
  let service: DatabaseResolverService;
  let syncStateSubject: SyncStateSubject;
  let migrationServiceSpy: any;
  let factory: {
    createDatabase: (dbName: string) => any;
    createRemoteDatabase: (dbName: string) => any;
  };
  const originalSessionType = environment.session_type;

  const testDbConfig: DbConfig = {
    dbNames: { app: "test-uuid-app", notifications: "test-uuid-notifications" },
    adapter: "indexeddb",
    migrationPending: false,
  };

  beforeEach(() => {
    syncStateSubject = new SyncStateSubject();
    migrationServiceSpy = {
      resolveDbConfig: vi
        .fn()
        .mockName("IndexeddbMigrationService.resolveDbConfig"),
      startMigrationIfPending: vi
        .fn()
        .mockName("IndexeddbMigrationService.startMigrationIfPending"),
    };
    migrationServiceSpy.resolveDbConfig.mockResolvedValue(testDbConfig);

    factory = {
      createDatabase: (dbName: string) => {
        if (environment.session_type === SessionType.online) {
          return new RemotePouchDatabase(dbName, null as any, syncStateSubject);
        }
        return new MemoryPouchDatabase(dbName, syncStateSubject);
      },
      // a real remote handle, as the service distinguishes one by its type -
      // standing a local database in for it would hide that. Initialized as
      // the real factory does, since nothing else in the session does it
      createRemoteDatabase: (dbName: string) => {
        const db = new RemotePouchDatabase(
          dbName,
          null as any,
          syncStateSubject,
        );
        db.init(dbName);
        return db;
      },
    };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: DatabaseFactoryService,
          useValue: factory,
        },
        {
          provide: IndexeddbMigrationService,
          useValue: migrationServiceSpy,
        },
      ],
    });
    service = TestBed.inject(DatabaseResolverService);

    // @ts-ignore - forcing this for stable test conditions
    service["sessionType"] = SessionType.mock;
  });

  afterEach(() => {
    environment.session_type = originalSessionType;
  });

  it("should clear last-sync markers before intentionally destroying databases", async () => {
    localStorage.setItem("LAST_SYNC_test-db", "2024-01-01T00:00:00.000Z");
    localStorage.setItem("other", "value");

    await service.destroyDatabases();

    expect(localStorage.getItem("LAST_SYNC_test-db")).toBeNull();
    expect(localStorage.getItem("other")).toBe("value");
    localStorage.removeItem("other");
  });

  it("should init database with resolved DB name from migration service", async () => {
    const defaultDb = service.getDatabase();
    vi.spyOn(defaultDb, "init");

    await service.initDatabasesForSession({
      name: "test-user",
      id: "test-uuid",
      roles: [],
    } as SessionInfo);

    expect(migrationServiceSpy.resolveDbConfig).toHaveBeenCalled();
    expect(defaultDb.init).toHaveBeenCalledWith("test-uuid-app");
  });

  it("should init the anonymous database with unauthenticatedSession flag", () => {
    // The bootstrap-environment forces session_type = online before Angular
    // DI starts when the URL is a /public-form/ route, so the factory will
    // already produce a RemotePouchDatabase by the time this method runs.
    environment.session_type = SessionType.online;
    const initSpy = vi.fn();
    vi.spyOn(factory, "createDatabase").mockImplementation((dbName: string) => {
      const db = new RemotePouchDatabase(dbName, null as any, syncStateSubject);
      db.init = initSpy;
      vi.spyOn(db, "isInitialized").mockReturnValue(false);
      return db;
    });

    service.initDatabasesForAnonymous();

    expect(initSpy).toHaveBeenCalledWith(undefined, {
      unauthenticatedSession: true,
    });
  });

  it("should not re-init the anonymous database if already initialized", () => {
    environment.session_type = SessionType.online;
    const initSpy = vi.fn();
    vi.spyOn(factory, "createDatabase").mockImplementation((dbName: string) => {
      const db = new RemotePouchDatabase(dbName, null as any, syncStateSubject);
      db.init = initSpy;
      vi.spyOn(db, "isInitialized").mockReturnValue(true);
      return db;
    });

    service.initDatabasesForAnonymous();

    expect(initSpy).not.toHaveBeenCalled();
  });

  it("should use legacy DB names when migration returns legacy config", async () => {
    migrationServiceSpy.resolveDbConfig.mockResolvedValue({
      dbNames: {
        app: "test-user-app",
        notifications: "notifications_test-uuid",
      },
      adapter: "idb",
      migrationPending: true,
    });

    const defaultDb = service.getDatabase();
    vi.spyOn(defaultDb, "init");

    await service.initDatabasesForSession({
      name: "test-user",
      id: "test-uuid",
      roles: [],
    } as SessionInfo);

    expect(defaultDb.init).toHaveBeenCalledWith("test-user-app");
  });

  it.each([
    // in demo mode the database is in-memory, although the resolved config asks for "indexeddb"
    ["memory", false],
    ["idb", false],
    ["indexeddb", true],
  ])(
    "supports purging local docs only if the app database actually runs on the indexeddb adapter (%s)",
    async (actualAdapter, expected) => {
      const appDb = service.getDatabase() as MemoryPouchDatabase;
      await service.initDatabasesForSession({
        name: "test-user",
        id: "test-uuid",
        roles: [],
      } as SessionInfo);
      if (actualAdapter !== "memory") {
        vi.spyOn(appDb, "getPouchDB").mockReturnValue({
          adapter: actualAdapter,
        } as unknown as PouchDB.Database);
      }

      expect(service.isIndexedDbAdapterSupported()).toBe(expected);
    },
  );

  describe("remote-only databases", () => {
    const REMOTE_ONLY_DB = "test-remote-only";
    const TEST_TYPE = "RemoteOnlyTestEntity";

    class RemoteOnlyTestEntity extends Entity {
      static override readonly DATABASE = REMOTE_ONLY_DB;
      static override readonly DATABASE_REMOTE_ONLY = true;
    }

    beforeEach(() => {
      entityRegistry.add(TEST_TYPE, RemoteOnlyTestEntity);
    });

    afterEach(() => {
      entityRegistry.delete(TEST_TYPE);
    });

    for (const sessionType of [SessionType.online, SessionType.mock]) {
      it(`should hand out an already initialized remote database in ${sessionType} mode`, () => {
        // @ts-ignore - forcing this for stable test conditions
        service["sessionType"] = sessionType;
        vi.spyOn(factory, "createRemoteDatabase");

        const db = service.getDatabase(REMOTE_ONLY_DB);

        // remote whatever the session: the data exists only on the server, and
        // this is the address requests must go to for a proxy to intercept them
        expect(factory.createRemoteDatabase).toHaveBeenCalledWith(
          REMOTE_ONLY_DB,
        );
        // an uninitialized database makes every read wait forever rather than fail
        expect(db.isInitialized()).toBe(true);
      });
    }

    it("should not subscribe it to the global changes feed", () => {
      // @ts-ignore - forcing this for stable test conditions
      service["sessionType"] = SessionType.online;
      const remoteDb = new MemoryPouchDatabase(
        REMOTE_ONLY_DB,
        syncStateSubject,
      );
      remoteDb.init(REMOTE_ONLY_DB);
      vi.spyOn(remoteDb, "changes");
      vi.spyOn(factory, "createRemoteDatabase").mockReturnValue(remoteDb);

      service.getDatabase(REMOTE_ONLY_DB);

      expect(remoteDb.changes).not.toHaveBeenCalled();
    });

    it("should leave it untouched when local databases are reset or destroyed", async () => {
      const appDb = service.getDatabase();
      const remoteOnlyDb = service.getDatabase(REMOTE_ONLY_DB);
      vi.spyOn(appDb, "reset").mockResolvedValue(undefined);
      vi.spyOn(appDb, "destroy").mockResolvedValue(undefined);
      vi.spyOn(remoteOnlyDb, "reset").mockResolvedValue(undefined);
      // destroy() on a remote handle would delete the database on the server
      vi.spyOn(remoteOnlyDb, "destroy").mockResolvedValue(undefined);

      await service.resetDatabases();
      await service.destroyDatabases();

      expect(appDb.reset).toHaveBeenCalled();
      expect(appDb.destroy).toHaveBeenCalled();
      expect(remoteOnlyDb.reset).not.toHaveBeenCalled();
      expect(remoteOnlyDb.destroy).not.toHaveBeenCalled();
    });
  });

  describe("storage persistence", () => {
    /**
     * Set up a service instance with a mocked navigator.storage.
     * This cannot use MockedTestingModule, which replaces the
     * DatabaseResolverService under test with a stub.
     */
    function setupWithNavigator(isPersisted: boolean) {
      const storage = {
        persisted: vi.fn().mockResolvedValue(isPersisted),
        persist: vi.fn().mockResolvedValue(true),
        estimate: vi.fn().mockResolvedValue({ usage: 1, quota: 2 }),
      } as unknown as StorageManager;

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: DatabaseFactoryService, useValue: factory },
          { provide: IndexeddbMigrationService, useValue: migrationServiceSpy },
          {
            provide: NAVIGATOR_TOKEN,
            useValue: { storage } as Partial<Navigator>,
          },
        ],
      });
      const svc = TestBed.inject(DatabaseResolverService);

      // @ts-ignore - forcing this for stable test conditions
      svc["sessionType"] = SessionType.mock;
      return { svc, storage };
    }

    const testSession = {
      name: "test-user",
      id: "test-uuid",
      roles: [],
    } as SessionInfo;

    it("should request persistent storage on session init", async () => {
      const { svc, storage } = setupWithNavigator(false);

      await svc.initDatabasesForSession(testSession);

      expect(storage.persist).toHaveBeenCalled();
    });

    it("should still request persistent storage when already granted", async () => {
      // persist() is idempotent and resolves true without re-prompting,
      // so it is called unconditionally rather than gated behind persisted()
      const { svc, storage } = setupWithNavigator(true);

      await svc.initDatabasesForSession(testSession);

      expect(storage.persist).toHaveBeenCalled();
    });
  });

  it("should tell the user if the local database was deleted by the browser although it had been synced", async () => {
    const storage = new Map<string, string>([
      [LAST_SYNC_KEY_PREFIX + testDbConfig.dbNames.app, "2026-10-01T10:00:00Z"],
    ]);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DatabaseFactoryService, useValue: factory },
        { provide: IndexeddbMigrationService, useValue: migrationServiceSpy },
        {
          provide: WINDOW_TOKEN,
          useValue: { indexedDB: { databases: async () => [] } },
        },
        {
          provide: NAVIGATOR_TOKEN,
          useValue: {
            storage: {
              persisted: async () => false,
              persist: async () => false,
            },
          } as Partial<Navigator>,
        },
        {
          provide: LOCAL_STORAGE_TOKEN,
          useValue: {
            getItem: (key: string) => storage.get(key) ?? null,
            setItem: (key: string, value: string) => storage.set(key, value),
            removeItem: (key: string) => storage.delete(key),
          },
        },
      ],
    });
    const svc = TestBed.inject(DatabaseResolverService);
    // @ts-ignore - forcing this for stable test conditions
    svc["sessionType"] = SessionType.mock;
    const alertService = TestBed.inject(AlertService);
    vi.spyOn(alertService, "addWarning").mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});

    try {
      await svc.initDatabasesForSession({
        name: "test-user",
        id: "test-uuid",
        roles: [],
      } as SessionInfo);

      // still reported: real data loss worth monitoring
      expect(errorSpy).toHaveBeenCalled();
      // persistence state is recorded on the event itself
      expect(errorSpy.mock.calls[0][1]).toMatchObject({
        storagePersisted: false,
      });
      expect(alertService.addWarning).toHaveBeenCalledWith(
        expect.stringContaining("may have been lost"),
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
