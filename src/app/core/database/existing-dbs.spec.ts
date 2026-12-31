import { ExistingDbs } from "./existing-dbs";
import { LAST_SYNC_KEY_PREFIX } from "#src/bootstrap-reset";

describe("ExistingDbs", () => {
  const IDB_VERSION = 5;
  const INDEXEDDB_VERSION = 10 ** 13;

  afterEach(() => localStorage.clear());

  it("should classify the databases by the adapter that created them", () => {
    const dbs = new ExistingDbs([
      { name: "_pouch_user-app", version: IDB_VERSION },
      { name: "_pouch_uuid-app", version: INDEXEDDB_VERSION },
    ]);

    expect(dbs.isIdbAdapterDb("user-app")).toBe(true);
    expect(dbs.isIndexeddbAdapterDb("user-app")).toBe(false);
    expect(dbs.isIndexeddbAdapterDb("uuid-app")).toBe(true);
    expect(dbs.has("other-app")).toBe(false);
  });

  it("should list the PouchDB databases with their last sync", () => {
    localStorage.setItem(LAST_SYNC_KEY_PREFIX + "uuid-app", "2026-12-01");
    const dbs = new ExistingDbs([
      { name: "_pouch_uuid-app", version: INDEXEDDB_VERSION },
      { name: "_pouch_user-app", version: IDB_VERSION },
      // not created by PouchDB
      { name: "sentry-offline", version: 1 },
      // PouchDB's own index of a view, holding no data of its own
      { name: "_pouch_uuid-app-mrview-7a1b2c", version: INDEXEDDB_VERSION },
    ]);

    expect(dbs.list(localStorage)).toEqual([
      { name: "uuid-app", adapter: "indexeddb", lastSync: "2026-12-01" },
      { name: "user-app", adapter: "idb", lastSync: undefined },
    ]);
  });
});
