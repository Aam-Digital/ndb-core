import type { Couchdb } from "./couchdb-client.js";

/** the change log of records in `app`, written by the replication-backend (if enabled) */
export const RECORD_AUDIT_DB = "app-audit";

/** records' histories per request */
const QUERY_BATCH_SIZE = 100;
/**
 * the first changes of `app-audit` read to find its oldest record: the changes feed merges the feeds of
 * the database's shards, so its start holds the oldest records of each shard
 */
const CHANGE_LOG_START_SAMPLE = 200;

/** a change to a record in `app-audit` */
export interface AuditRecord {
  entityId: string;
  operation: string;
  rev?: string;
  parentRev?: string;
  /** jsondiffpatch delta from the previous revision; for a create `[doc]`, for a `baseline` the whole doc */
  diff?: unknown;
  timestamp: string;
  user?: { id?: string; name?: string };
}

export interface RecordHistory {
  /** when the change log started (its oldest record): changes before are not in it */
  startedAt?: string;
  /** the changes per record id, in no particular order */
  changes: Map<string, AuditRecord[]>;
}

/**
 * The change history of the given records from `app-audit`, in a fixed number of requests per
 * {@link QUERY_BATCH_SIZE} records.
 *
 * @return undefined if the system has no change log
 */
export async function loadRecordHistory(
  couchdb: Couchdb,
  ids: string[],
): Promise<RecordHistory | undefined> {
  if (!(await couchdb.databaseExists(RECORD_AUDIT_DB))) return undefined;
  const changes = new Map<string, AuditRecord[]>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += QUERY_BATCH_SIZE) {
    const response = (await couchdb.post(
      `/${RECORD_AUDIT_DB}/_all_docs/queries`,
      {
        queries: unique.slice(i, i + QUERY_BATCH_SIZE).map((id) => ({
          startkey: `AuditRecord:${id}:`,
          endkey: `AuditRecord:${id}:\ufff0`,
          include_docs: true,
        })),
      },
    )) as { results: { rows: { doc?: AuditRecord }[] }[] };
    for (const { rows } of response.results) {
      for (const { doc } of rows) {
        if (!doc) continue;
        changes.set(doc.entityId, [...(changes.get(doc.entityId) ?? []), doc]);
      }
    }
  }
  return { startedAt: await getChangeLogStart(couchdb), changes };
}

/**
 * When the file was uploaded: the latest change that set the record's field to the file's name. The app
 * saves the record with the new file name (and syncs it) right before it uploads the file, while the upload
 * itself is not in any audit log. Undefined if the change log has no such change (e.g. the field was set
 * before auditing started).
 */
export function uploadTime(
  changes: AuditRecord[],
  field: string,
  fileName: string,
): string | undefined {
  return changes
    .filter((change) => valueSetBy(change, field) === fileName)
    .map((change) => change.timestamp)
    .sort()
    .pop();
}

/** the time of the oldest record in `app-audit` (see {@link CHANGE_LOG_START_SAMPLE}) */
async function getChangeLogStart(
  couchdb: Couchdb,
): Promise<string | undefined> {
  const changes = await couchdb.get<{
    results: { doc?: AuditRecord }[];
  }>(
    `/${RECORD_AUDIT_DB}/_changes?limit=${CHANGE_LOG_START_SAMPLE}&include_docs=true`,
  );
  return changes.results
    .map(({ doc }) => doc?.timestamp)
    .filter((at): at is string => !!at)
    .sort()[0];
}

/**
 * The value the change set the field to, from its jsondiffpatch delta: `[doc]` for a create,
 * `{ field: [new] }` if added, `{ field: [old, new] }` if changed (a cleared field, `[old, 0, 0]`,
 * and a `baseline`, which only shows the state when auditing started, set nothing).
 */
export function valueSetBy(change: AuditRecord, field: string): unknown {
  if (change.operation === "baseline" || change.operation === "delete") {
    return undefined;
  }
  const diff = change.diff as
    [Record<string, unknown>] | Record<string, unknown> | undefined;
  if (Array.isArray(diff)) return diff[0]?.[field];
  const delta = diff?.[field];
  if (!Array.isArray(delta)) return undefined;
  if (delta.length === 1) return delta[0];
  if (delta.length === 2) return delta[1];
  return undefined;
}
