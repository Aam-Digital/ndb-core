import { WriteConflictError } from "./database-errors";
import { classifyError } from "../../logging/error-classification";
/*
 *     This file is part of ndb-core.
 *
 *     ndb-core is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     ndb-core is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU General Public License for more details.
 *
 *     You should have received a copy of the GNU General Public License
 *     along with ndb-core.  If not, see <http://www.gnu.org/licenses/>.
 */

import type { Mock } from "vitest";
import {
  LOCAL_DB_REVS_LIMIT,
  PouchDatabase,
  DatabaseException,
} from "./pouch-database";
import { databaseError } from "./database-exception";
import { MemoryPouchDatabase } from "./memory-pouch-database";
import { SyncStateSubject } from "app/core/session/session-type";
import { Logging } from "../../logging/logging.service";
import { ConnectivityError } from "#src/app/utils/backend-errors";

describe("PouchDatabase tests", () => {
  let database: PouchDatabase;
  let syncStateSubject: SyncStateSubject;

  beforeEach(() => {
    syncStateSubject = new SyncStateSubject();
    database = new MemoryPouchDatabase("unit-test-db", syncStateSubject);
    database.init();
  });

  afterEach(() => database.destroy());

  it("get object by _id after put into database", async () => {
    const id = "test_id";
    const name = "test";
    const count = 42;
    const testData = { _id: id, name: name, count: count };
    await database.put(testData);
    const resultData = await database.get(id);
    expect(resultData).toEqual(
      expect.objectContaining({
        _id: id,
        name: name,
        count: count,
      }),
    );
  });

  it("put two objects with different _id", async () => {
    const data1 = { _id: "test_id", name: "test" };
    const data2 = { _id: "other_id", name: "test2" };
    await database.put(data1);
    await database.put(data2);
    const result = await database.get(data1._id);
    expect(result._id).toBe(data1._id);
    const result2 = await database.get(data2._id);
    expect(result2._id).toBe(data2._id);
  });

  it("fails to get by not existing _id", () => {
    return expect(database.get("some_id")).rejects.toThrow();
  });

  it("rejects putting new object with existing _id and no _rev with forceOverwrite being false", async () => {
    const testData = { _id: "test_id", name: "test", count: 42 };
    const duplicateData = { _id: "test_id", name: "duplicate", count: 43 };
    await database.put(testData);
    const result = await database.get(testData._id);
    expect(result._id).toBe(testData._id);
    await expect(database.put(duplicateData)).rejects.toThrow();
    const result2 = await database.get(testData._id);
    expect(result2.name).toBe(testData.name);
  });

  it("allows overwriting an existing object with existing _id and no _rev with forceOverwrite being true", async () => {
    const testData = { _id: "test_id", name: "test", count: 42 };
    const duplicateData = { _id: "test_id", name: "duplicate", count: 43 };
    await database.put(testData);
    const result = await database.get(testData._id);
    expect(result._id).toBe(testData._id);
    await expect(database.put(duplicateData, true)).resolves.not.toThrow();
    const result2 = await database.get(testData._id);
    expect(result2.name).toBe(duplicateData.name);
  });

  it("allows overwriting object with existing _id and a wrong _rev with forceOverwrite being true", async () => {
    const testData = { _id: "test_id", name: "test" };
    const duplicateData = {
      _id: "test_id",
      name: "duplicate",
      _rev: "1234blabla",
    };
    await database.put(testData);
    const result = await database.get(testData._id);
    expect(result._id).toBe(testData._id);
    await expect(database.put(duplicateData, true)).resolves.not.toThrow();
    const result2 = await database.get(testData._id);
    expect(result2.name).toBe(duplicateData.name);
  });

  it("allows saving a new object even when the _rev field is set with forceOverwrite being true", async () => {
    const testData = { _id: "test_id", name: "test", _rev: "1234blabla" };
    await expect(database.put(testData, true)).resolves.not.toThrow();
    const result2 = await database.get(testData._id);
    expect(result2.name).toBe(testData.name);
  });

  it("removes an existing object", async () => {
    const id = "test_id";
    const name = "test";
    const count = 42;
    const testData = { _id: id, name: name, count: count };
    await database.put(testData);
    await expect(database.get(testData._id)).resolves.not.toThrow();
    const savedDocument = await database.get(testData._id);
    await database.remove(savedDocument);
    await expect(database.get(testData._id)).rejects.toThrow();
  });

  it("returns undefined on get by not existing entityId with returnUndefined parameter", async () => {
    const result = await database.get("some_id", {}, true);
    expect(result).toBeUndefined();
  });

  it("getAll returns all objects", async () => {
    const testData1 = { _id: "x:test_id", name: "test", count: 42 };
    const testData2 = { _id: "y:two", name: "two" };
    await database.put(testData1);
    await database.put(testData2);
    const result = await database.getAll();
    expect(result.map((el) => el._id)).toContain(testData1._id);
    expect(result.map((el) => el._id)).toContain(testData2._id);
    expect(result).toHaveLength(2);
  });

  it("getAll returns prefixed objects", async () => {
    const testData1 = { _id: "x:test_id", name: "test", count: 42 };
    const testData2 = { _id: "y:two", name: "two" };
    const prefix = "x";
    await database.put(testData1);
    await database.put(testData2);
    const result = await database.getAll(prefix);
    expect(result).toHaveLength(1);
    expect(result.map((el) => el._id)).toContain(testData1._id);
    expect(result.map((el) => el._id)).not.toContain(testData2._id);
  });

  it("saveDatabaseIndex creates new index", async () => {
    const testIndex = { _id: "_design/test_index", views: { a: {}, b: {} } };
    vi.spyOn(database, "put").mockResolvedValue(undefined);

    await database.saveDatabaseIndex(testIndex);
    expect(database.put).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: testIndex._id,
        views: testIndex.views,
        aam_version: "test",
      }),
    );
  });

  it("saveDatabaseIndex updates existing index", async () => {
    const testIndex = { _id: "_design/test_index", views: { a: {}, b: {} } };
    await database.put({
      _id: testIndex._id,
      views: { a: {} },
    });
    const existingIndex = await database.get(testIndex._id);
    vi.spyOn(database, "put").mockResolvedValue(undefined);

    await database.saveDatabaseIndex(testIndex);
    expect(database.put).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: testIndex._id,
        _rev: existingIndex._rev,
        views: testIndex.views,
        aam_version: "test",
      }),
    );
  });

  it("saveDatabaseIndex does not update unchanged index", async () => {
    const testIndex = { _id: "_design/test_index", views: { a: {}, b: {} } };
    const existingIndex = {
      _id: "_design/test_index",
      views: testIndex.views,
    };
    await database.put(existingIndex);
    vi.spyOn(database, "put").mockResolvedValue(undefined);

    await database.saveDatabaseIndex(testIndex);
    expect(database.put).not.toHaveBeenCalled();
  });

  it("saveDatabaseIndex always updates local index even if server has newer version", async () => {
    const testIndex = { _id: "_design/test_index", views: { a: {}, b: {} } };
    const existingIndex = {
      _id: "_design/test_index",
      views: { old: {} },
      aam_version: "v99.0.0",
    };
    await database.put(existingIndex);
    const existingDoc = await database.get(existingIndex._id);
    vi.spyOn(database, "put").mockResolvedValue(undefined);

    await database.saveDatabaseIndex(testIndex);
    expect(database.put).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: testIndex._id,
        _rev: existingDoc._rev,
        views: testIndex.views,
        aam_version: "test",
      }),
    );
  });

  it("reports a failed index creation when querying that missing index", async () => {
    const creationError = new Error("Missing permission");
    vi.spyOn(database, "put").mockRejectedValue(creationError);
    await database.saveDatabaseIndex({
      _id: "_design/test_index",
      views: { by_x: { map: "(doc) => emit(doc.x)" } },
    });

    const queryError = await database
      .query("test_index/by_x", {})
      .catch((err) => err);

    expect(queryError).toEqual(
      expect.objectContaining({
        details: { index: "test_index/by_x" },
        cause: creationError,
      }),
    );
  });

  it("query simply calls through to pouchDB query", async () => {
    const testQuery = "testquery";
    const testQueryResults = { rows: [] } as any;
    const pouchDB = database.getPouchDB();
    vi.spyOn(pouchDB, "query").mockResolvedValue(testQueryResults);

    const result = await database.query(testQuery, {});
    expect(result).toEqual(testQueryResults);
    expect(pouchDB.query).toHaveBeenCalledWith(testQuery, {});
  });

  it("writes all the docs to the database with putAll", async () => {
    await database.putAll([
      {
        _id: "5",
        name: "The Grinch",
      },
      {
        _id: "8",
        name: "Santa Claus",
      },
    ]);

    await expect(database.get("5")).resolves.toEqual(
      expect.objectContaining({
        _id: "5",
        name: "The Grinch",
      }),
    );
    await expect(database.get("8")).resolves.toEqual(
      expect.objectContaining({
        _id: "8",
        name: "Santa Claus",
      }),
    );
  });

  it("Throws errors for each conflict individually", async () => {
    const resolveConflictSpy = vi.spyOn(database as any, "resolveConflict");
    const conflictError = new Error();
    resolveConflictSpy.mockRejectedValue(conflictError);
    await database.put({
      _id: "3",
      name: "Rudolph, the Red-Nosed Reindeer",
    });
    const dataWithConflicts = [
      {
        _id: "3",
        name: "Rudolph, the Pink-Nosed Reindeer",
        _rev: "1-invalid_rev",
      },
      {
        _id: "4",
        name: "Dasher",
      },
      {
        _id: "5",
        name: "Dancer",
      },
    ];

    await expect(database.putAll(dataWithConflicts)).rejects.toEqual([
      expect.any(Error),
      expect.objectContaining({ id: "4", ok: true }),
      expect.objectContaining({ id: "5", ok: true }),
    ]);
    expect(vi.mocked(resolveConflictSpy).mock.calls).toEqual([
      [
        {
          _id: "3",
          name: "Rudolph, the Pink-Nosed Reindeer",
          _rev: "1-invalid_rev",
        },
        false,
        expect.objectContaining({ status: 409 }),
      ],
    ]);
  });

  it("rejects with the results when the server refused a document", async () => {
    const results = [
      { ok: true, id: "1", rev: "1-a" },
      // a remote database reports this as a plain object, not an Error
      { id: "2", error: "forbidden", name: "forbidden", status: 500 },
    ];
    vi.spyOn(database.getPouchDB(), "bulkDocs").mockResolvedValue(
      results as any,
    );

    await expect(database.putAll([{ _id: "1" }, { _id: "2" }])).rejects.toEqual(
      results,
    );
  });

  describe("counting document update conflicts", () => {
    const STALE = { _id: "Child:1", name: "Rudolph", _rev: "1-invalid_rev" };
    let eventTrack: Mock;

    /** The tracked events, once analytics has resolved asynchronously. */
    const tracked = () =>
      vi.waitFor(() => {
        expect(eventTrack).toHaveBeenCalled();
        return eventTrack.mock.calls;
      });

    beforeEach(async () => {
      eventTrack = vi.fn();
      database.analytics = () => Promise.resolve({ eventTrack } as any);
      await database.put({ _id: "Child:1", name: "Rudolph" });
    });

    it("counts a conflict that could not be resolved, by entity type only", async () => {
      await expect(database.put({ ...STALE })).rejects.toBeInstanceOf(
        WriteConflictError,
      );

      // the document ID must never be reported - see #4174
      expect(await tracked()).toEqual([
        [
          "unresolved",
          { category: "document_update_conflict", label: "Child" },
        ],
      ]);
    });

    it("counts a conflict that was overwritten on the caller's request", async () => {
      await database.put({ ...STALE }, true);

      expect((await tracked())[0][0]).toBe("overwritten");
    });

    it("does not count a conflict when the write that would resolve it fails", async () => {
      // the overwrite can conflict again (another writer got in between), and
      // then the retry reports its own outcome - counting up front would count
      // a save that never happened, and count one conflict twice
      const pouchDB = (database as any).pouchDB;
      const realPut = pouchDB.put.bind(pouchDB);
      let puts = 0;
      vi.spyOn(pouchDB, "put").mockImplementation(
        (doc: any, ...rest: any[]) => {
          puts++;
          // 1st is the caller's forced put (conflicts), 2nd the overwrite attempt
          return puts === 2
            ? Promise.reject(Object.assign(new Error("nope"), { status: 500 }))
            : realPut(doc, ...rest);
        },
      );

      await expect(database.put({ ...STALE }, true)).rejects.toBeInstanceOf(
        DatabaseException,
      );

      // analytics resolves asynchronously, so give it the chance to be called
      await new Promise((resolve) => setTimeout(resolve));
      expect(eventTrack).not.toHaveBeenCalled();
    });

    it("counts a conflict once, not twice, when the overwrite conflicts again", async () => {
      // the retry reports "unresolved" itself, so reporting "overwritten" up
      // front would count the same conflict under two outcomes
      const pouchDB = (database as any).pouchDB;
      const realPut = pouchDB.put.bind(pouchDB);
      let puts = 0;
      vi.spyOn(pouchDB, "put").mockImplementation(
        (doc: any, ...rest: any[]) => {
          puts++;
          // another writer wins the race on the overwrite attempt too
          return puts === 2
            ? Promise.reject(
                Object.assign(new Error("conflict"), { status: 409 }),
              )
            : realPut(doc, ...rest);
        },
      );

      await expect(database.put({ ...STALE }, true)).rejects.toBeInstanceOf(
        WriteConflictError,
      );

      await new Promise((resolve) => setTimeout(resolve));
      expect(eventTrack.mock.calls).toEqual([
        [
          "unresolved",
          { category: "document_update_conflict", label: "Child" },
        ],
      ]);
    });

    it("still saves when analytics is unavailable", async () => {
      database.analytics = () => Promise.resolve(null);

      await expect(database.put({ ...STALE }, true)).resolves.toEqual(
        expect.objectContaining({ ok: true }),
      );
    });

    it("still saves when counting the conflict fails", async () => {
      database.analytics = () => Promise.reject(new Error("analytics is down"));

      await expect(database.put({ ...STALE }, true)).resolves.toEqual(
        expect.objectContaining({ ok: true }),
      );
    });

    it("counts a conflict during putAll without alerting on it", async () => {
      const warn = vi.spyOn(Logging, "warn") as unknown as Mock;
      warn.mockClear();

      // the batch still rejects, so the caller is not left thinking it saved
      await expect(database.putAll([{ ...STALE }])).rejects.toBeTruthy();

      expect((await tracked())[0][0]).toBe("unresolved");
      expect(
        warn.mock.calls.filter(
          ([message]) => message === "error during putAll",
        ),
      ).toEqual([]);
    });
  });

  it("should correctly determine if database is empty", async () => {
    await expect(database.isEmpty()).resolves.toEqual(true);

    await database.put({ _id: "User:test" });

    await expect(database.isEmpty()).resolves.toEqual(false);
  });

  it("does not offer itself for bookmark-based pagination, although it can run a find", async () => {
    // the local engine has no cursor, so the bookmark is only a position -
    // enough for a caller that passes it back unread, not the contract
    // production code picks a paginated data source on
    expect(database.supportsFind()).toBe(false);

    await expect(database.find("Test", {})).resolves.toEqual(
      expect.objectContaining({ docs: [] }),
    );
  });

  it("keeps only a limited revision history of documents written into the local database", async () => {
    // a document updated very often on the server: storing its full revision tree
    // overflows the browser's stack in the indexeddb adapter (#4631)
    const serverRevisionCount = 1000;
    const localDatabase = new PouchDatabase(
      "unit-test-local-db",
      syncStateSubject,
    );
    localDatabase.init("unit-test-local-db", { adapter: "memory" });
    const pouchDB = localDatabase.getPouchDB();

    // written like replication does: with the server's revision history
    await pouchDB.bulkDocs(
      [
        {
          _id: "Config:CONFIG_ENTITY",
          _rev: `${serverRevisionCount}-r0`,
          _revisions: {
            start: serverRevisionCount,
            ids: Array.from({ length: serverRevisionCount }, (_, i) => `r${i}`),
          },
        },
      ],
      { new_edits: false },
    );

    const doc = await pouchDB.get("Config:CONFIG_ENTITY", { revs: true });
    expect(doc._revisions.ids).toHaveLength(LOCAL_DB_REVS_LIMIT);
    expect(doc._rev).toBe(`${serverRevisionCount}-r0`);

    await localDatabase.destroy();
  });

  it("rejects a find before creating any index, if it cannot page through query results", async () => {
    // a plain PouchDatabase, like the synced local one, has no way to page
    const localDatabase = new PouchDatabase(
      "unit-test-local-db",
      syncStateSubject,
    );
    localDatabase.init("unit-test-local-db", { adapter: "memory" });
    const createIndex = vi.spyOn(localDatabase.getPouchDB(), "createIndex");

    await expect(
      localDatabase.find("Test", {}, undefined, { prop: "name", dir: "asc" }),
    ).rejects.toThrow(/not supported by this database/);
    expect(createIndex).not.toHaveBeenCalled();

    await localDatabase.destroy();
  });

  describe("changes feed", () => {
    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("retries after a failure, e.g. while offline", async () => {
      vi.useFakeTimers();
      const failure = new ConnectivityError("Failed to fetch from DB", {
        status: 0,
      });
      const feed = {
        addListener: () => feed,
        catch: (onError: (err: unknown) => void) => onError(failure),
      };
      const changes = vi
        .spyOn(database.getPouchDB(), "changes")
        .mockReturnValue(feed as any);
      vi.spyOn(Logging, "error").mockImplementation(() => undefined);

      database.changes();
      await vi.advanceTimersByTimeAsync(10000);

      expect(changes).toHaveBeenCalledTimes(2);
    });
  });

  describe("purge", () => {
    it("should purge doc and emit changes deletion event", async () => {
      await database.put({ _id: "Child:2", name: "test" });

      const db = database.getPouchDB();
      const rawPurgeSpy = vi.fn().mockResolvedValue({});
      (db as any).purge = rawPurgeSpy;

      const emittedChanges: any[] = [];
      database.changes().subscribe((doc) => emittedChanges.push(doc));

      const result = await database.purge("Child:2");

      expect(result).toBe(true);
      expect(rawPurgeSpy).toHaveBeenCalledTimes(1);
      expect(vi.mocked(rawPurgeSpy).mock.calls[0][0]).toBe("Child:2");
      expect(emittedChanges).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            _id: "Child:2",
            _deleted: true,
            _purged: true,
          }),
        ]),
      );
    });

    it("should return false if the document does not exist", async () => {
      const result = await database.purge("NonExistent:1");

      expect(result).toBe(false);
    });

    it("should throw error if purge fails with other than 404", async () => {
      await database.put({ _id: "Child:1", name: "test" });

      const db = database.getPouchDB();
      (db as any).purge = vi
        .fn()
        .mockRejectedValue({ status: 500, message: "server error" });

      await expect(database.purge("Child:1")).rejects.toEqual(
        expect.objectContaining({ status: 500 }),
      );
    });

    it("should purge all conflicting revisions of a document", async () => {
      await database.put({ _id: "Child:1", name: "test" });

      const db = database.getPouchDB();
      const rawPurgeSpy = vi.fn().mockResolvedValue({});
      (db as any).purge = rawPurgeSpy;

      // Simulate a doc with one conflict
      const realGet = db.get.bind(db);
      vi.spyOn(db, "get").mockImplementation(async (id: string, opts?: any) => {
        const doc = await realGet(id, opts);
        if (opts?.conflicts) {
          (doc as any)._conflicts = ["1-conflict"];
        }
        return doc;
      });

      const result = await database.purge("Child:1");

      expect(result).toBe(true);
      expect(db.get).toHaveBeenCalledWith(
        "Child:1",
        expect.objectContaining({ conflicts: true }),
      );
      expect(rawPurgeSpy).toHaveBeenCalledTimes(2);
      expect(vi.mocked(rawPurgeSpy).mock.calls[0][0]).toBe("Child:1");
      expect(vi.mocked(rawPurgeSpy).mock.calls[1]).toEqual([
        "Child:1",
        "1-conflict",
      ]);
    });
  });
});

describe("databaseError", () => {
  it("keeps name as 'DatabaseException' for stable Sentry grouping", () => {
    const ex = databaseError(
      { status: 404, name: "not_found", message: "missing" },
      "Entity:1",
    );

    expect(ex).toMatchObject({
      name: "DatabaseException",
      entityId: "Entity:1",
      message: "missing",
    });
  });

  it.each([
    [
      "an expired session",
      { status: 401, reason: "exp not in future", message: "unauthorized" },
      "session-expired",
    ],
    [
      "a record the user may not read (401)",
      { status: 401, reason: "User is not permitted", message: "unauthorized" },
      "not-permitted",
    ],
    [
      "a record the user may not read (403)",
      { status: 403, message: "forbidden" },
      "not-permitted",
    ],
    [
      "another 401 (a misconfiguration)",
      { status: 401, reason: "Unknown kid", message: "unauthorized" },
      undefined,
    ],
    [
      "a broken IndexedDB",
      { status: 500, name: "indexed_db_went_bad", message: "unknown" },
      "local-storage",
    ],
    [
      "multi-tab corruption",
      {
        status: 500,
        name: "unknown_error",
        message: "Database encountered an unknown error",
        reason: "transaction was aborted",
      },
      // recognised and reported by the PouchdbCorruptionRecoveryService instead
      undefined,
    ],
    ["a missing document", { status: 404, message: "missing" }, undefined],
  ])("is classified as the kind of failure: %s", (_, error, expected) => {
    expect(classifyError(databaseError(error))).toBe(expected);
  });
});
