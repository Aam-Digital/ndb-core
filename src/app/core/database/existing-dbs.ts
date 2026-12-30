import { Logging } from "../logging/logging.service";
import { LAST_SYNC_KEY_PREFIX } from "#src/bootstrap-reset";

/** PouchDB prefixes its IndexedDB database names with this (all adapters) */
const POUCH_DB_PREFIX = "_pouch_";

/** The IndexedDB version of DBs of the "indexeddb" adapter (the "idb" adapter uses 5) */
const MIN_INDEXEDDB_ADAPTER_VERSION = 10 ** 13;

/** PouchDB keeps the index of each map/reduce view in a database of its own */
const VIEW_INDEX_MARKER = "-mrview-";

/** A PouchDB database stored in this browser */
export interface LocalDatabaseInfo {
  /** the PouchDB name, without the IndexedDB prefix */
  name: string;
  /** the PouchDB adapter that created it */
  adapter: "idb" | "indexeddb";
  /** when this database last completed a sync, if it ever did */
  lastSync?: string;
}

/** The PouchDB DBs in IndexedDB, by the adapter that created them */
export class ExistingDbs {
  constructor(private readonly dbs: IDBDatabaseInfo[]) {}

  isIdbAdapterDb(name: string): boolean {
    const db = this.find(name);
    return !!db && (db.version ?? 0) < MIN_INDEXEDDB_ADAPTER_VERSION;
  }

  isIndexeddbAdapterDb(name: string): boolean {
    const db = this.find(name);
    return !!db && (db.version ?? 0) >= MIN_INDEXEDDB_ADAPTER_VERSION;
  }

  has(name: string): boolean {
    return !!this.find(name);
  }

  /** the number of IndexedDB databases, including those not created by PouchDB */
  get count(): number {
    return this.dbs.length;
  }

  /**
   * All PouchDB databases in this browser holding data, whatever session they belong to.
   * Needed to report the databases of a session that is not the current one.
   * The view indexes PouchDB derives from them are left out: they hold no data of their own.
   */
  list(localStorage: Storage): LocalDatabaseInfo[] {
    return this.dbs
      .filter(
        (db) =>
          db.name?.startsWith(POUCH_DB_PREFIX) &&
          !db.name.includes(VIEW_INDEX_MARKER),
      )
      .map((db): LocalDatabaseInfo => {
        const name = db.name.slice(POUCH_DB_PREFIX.length);
        return {
          name,
          adapter:
            (db.version ?? 0) >= MIN_INDEXEDDB_ADAPTER_VERSION
              ? "indexeddb"
              : "idb",
          lastSync:
            localStorage.getItem(LAST_SYNC_KEY_PREFIX + name) ?? undefined,
        };
      });
  }

  private find(name: string): IDBDatabaseInfo | undefined {
    return this.dbs.find((db) => db.name === POUCH_DB_PREFIX + name);
  }
}

/** @return the PouchDB DBs in IndexedDB, or undefined if they cannot be listed (not available in all browsers) */
export async function findExistingDbs(
  window?: Window,
): Promise<ExistingDbs | undefined> {
  try {
    const dbs = await window?.indexedDB?.databases?.();
    return dbs && new ExistingDbs(dbs);
  } catch (err) {
    Logging.debug("cannot list the IndexedDB DBs", err);
    return undefined;
  }
}
