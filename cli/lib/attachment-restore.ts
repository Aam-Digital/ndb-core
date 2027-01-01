import type { Couchdb } from "./couchdb-client.js";
import { describeError } from "./describe-error.js";

export const ATTACHMENTS_DB = "app-attachments";
/** the audit log of `app-attachments`, written by the replication-backend (if enabled) */
export const ATTACHMENTS_AUDIT_DB = `${ATTACHMENTS_DB}-audit`;

/** the user of the audit records the CLI writes for its restores */
export const RESTORE_USER = { id: "ndb-cli", name: "ndb-cli", roles: [] };

const BATCH_SIZE = 1000;
const RESTORE_BATCH_SIZE = 50;

/** a revision of a doc in `app-attachments`, with its attachment stubs (not the files) */
export interface AttachmentsDoc {
  _id: string;
  _rev?: string;
  _deleted?: boolean;
  _attachments?: Record<string, { content_type: string; data?: string }>;
  _revisions?: { start: number; ids: string[] };
}

/**
 * Fetch docs of `app-attachments`, a specific rev or the current one, with their attachment stubs.
 * Revisions no longer available (compacted) are left out; a deleted doc is returned as its
 * tombstone (`_deleted: true`) if requested by its rev.
 *
 * @param query e.g. `revs=true` for the `_revisions` of each doc
 */
export async function bulkGetAttachmentsDocs(
  couchdb: Couchdb,
  docs: { id: string; rev?: string }[],
  query = "",
): Promise<AttachmentsDoc[]> {
  const found: AttachmentsDoc[] = [];
  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const response = (await couchdb.post(
      `/${ATTACHMENTS_DB}/_bulk_get${query ? "?" + query : ""}`,
      { docs: docs.slice(i, i + BATCH_SIZE) },
    )) as {
      results: { docs: ({ ok: AttachmentsDoc } | { error: object })[] }[];
    };
    for (const result of response.results) {
      for (const entry of result.docs) {
        if ("ok" in entry) found.push(entry.ok);
      }
    }
  }
  return found;
}

/** the files to copy back into one record's attachments doc */
export interface AttachmentsRestore {
  entityId: string;
  /** attachment names and the revision to copy each from; of several sources for a name, the first wins */
  files: { name: string; fromRev: string }[];
}

/** what happened to one {@link AttachmentsRestore}, for its audit record */
export interface AttachmentsRestoreOutcome {
  /** the names of the files added */
  added: string[];
  /** the attachments doc before the restore: its tombstone if deleted, undefined if missing */
  current?: AttachmentsDoc;
  /** the rev written, if any file was added */
  rev?: string;
  /** files whose source revision is no longer available (compacted since the scan) */
  unavailable: { name: string; fromRev: string }[];
}

export interface AttachmentsRestoreResult {
  /** records that got files back, with the names of the files */
  restored: { entityId: string; files: string[] }[];
  /** records whose files are all present already (e.g. restored before or uploaded again) */
  unchanged: string[];
  failed: { entityId: string; error: string }[];
  /** restore records added to `app-attachments-audit` */
  auditRecords: number;
}

/**
 * Copy files from earlier revisions back into the current attachments docs (recreated if deleted), as a
 * new revision, which compaction keeps. Files present in the current doc are never overwritten, so newer
 * uploads win and running this again changes nothing. A file whose source revision is no longer
 * available is reported as failed.
 *
 * @param auditRecord the record to append to `app-attachments-audit` for a restore, or undefined for
 *   none (existing records are never changed); the CLI writes to CouchDB directly, so the
 *   replication-backend cannot record it
 * @param onProgress called after each record
 */
export async function restoreAttachments<R extends AttachmentsRestore>(
  couchdb: Couchdb,
  restores: R[],
  auditRecord: (
    restore: R,
    outcome: AttachmentsRestoreOutcome,
  ) => object | undefined,
  onProgress: (done: number, total: number) => void = () => {},
): Promise<AttachmentsRestoreResult> {
  const result: AttachmentsRestoreResult = {
    restored: [],
    unchanged: [],
    failed: [],
    auditRecords: 0,
  };
  let done = 0;
  for (let i = 0; i < restores.length; i += RESTORE_BATCH_SIZE) {
    const batch = restores.slice(i, i + RESTORE_BATCH_SIZE);
    const current = new Map(
      (
        await bulkGetAttachmentsDocs(
          couchdb,
          batch.map((r) => ({ id: r.entityId })),
        )
      ).map((doc) => [doc._id, doc]),
    );
    // only the file names and types; the files themselves are copied one by one
    const sourceRevs = new Map<string, { id: string; rev: string }>();
    for (const { entityId, files } of batch) {
      for (const { fromRev } of files) {
        sourceRevs.set(`${entityId}@${fromRev}`, {
          id: entityId,
          rev: fromRev,
        });
      }
    }
    const sources = new Map(
      (await bulkGetAttachmentsDocs(couchdb, [...sourceRevs.values()])).map(
        (doc) => [`${doc._id}@${doc._rev}`, doc],
      ),
    );

    const auditDocs: object[] = [];
    for (const restore of batch) {
      const id = restore.entityId;
      const source = (fromRev: string) => sources.get(`${id}@${fromRev}`);
      const unavailable = restore.files.filter((f) => !source(f.fromRev));
      try {
        const doc = current.get(id);
        const live = doc && !doc._deleted ? doc : undefined;
        const { added, rev } = await copyAttachments(
          couchdb,
          id,
          live,
          restore.files
            .filter((f) => source(f.fromRev))
            .map((f) => ({ name: f.name, from: source(f.fromRev)! })),
        );
        if (added.length > 0) {
          result.restored.push({ entityId: id, files: added });
        } else if (unavailable.length === 0) {
          result.unchanged.push(id);
        }
        if (unavailable.length > 0) {
          result.failed.push({
            entityId: id,
            error:
              "revision no longer available (compacted) for " +
              unavailable.map((f) => `${f.name} (rev ${f.fromRev})`).join(", "),
          });
        }
        const audit = auditRecord(restore, {
          added,
          current: doc,
          rev,
          unavailable,
        });
        if (audit) auditDocs.push(audit);
      } catch (err) {
        // files restored before the error stay; a rerun adds the rest
        result.failed.push({ entityId: id, error: describeError(err) });
      }
      onProgress(++done, restores.length);
    }

    if (auditDocs.length > 0) {
      const rows = (await couchdb.putAll(auditDocs, ATTACHMENTS_AUDIT_DB)) as {
        id: string;
        ok?: boolean;
        error?: string;
        reason?: string;
      }[];
      for (const row of rows) {
        if (row.ok) {
          result.auditRecords++;
        } else {
          result.failed.push({
            entityId: row.id,
            error: `audit record: ${row.error}: ${row.reason}`,
          });
        }
      }
    }
  }
  return result;
}

/**
 * Copy files out of earlier revisions into the current attachments doc, one request per file (raw binary,
 * like an upload in the app), so no request gets larger than the proxy accepts.
 *
 * Files present in the current doc are never overwritten; of several sources for the same file, the
 * first wins.
 *
 * @param id the attachments doc (= the record's id)
 * @param current the live attachments doc, undefined if it is deleted or missing (then it is created again)
 * @param files the attachment names to copy and the revision to copy each from
 * @return the names of the files added and the resulting rev, if any
 */
async function copyAttachments(
  couchdb: Couchdb,
  id: string,
  current: AttachmentsDoc | undefined,
  files: { name: string; from: AttachmentsDoc }[],
): Promise<{ added: string[]; rev?: string }> {
  const present = new Set(Object.keys(current?._attachments ?? {}));
  // a deleted doc is recreated on top of its tombstone without `_rev`
  let rev = current?._rev;
  const added: string[] = [];
  for (const { name, from } of files) {
    const file = from._attachments?.[name];
    if (present.has(name) || !file) continue;
    const filePath = `${encodeURIComponent(id)}/${encodeURIComponent(name)}`;
    const data = await couchdb.getAttachment(
      `/${ATTACHMENTS_DB}/${filePath}?rev=${encodeURIComponent(from._rev!)}`,
    );
    const written = await couchdb.putAttachment(
      filePath + (rev ? `?rev=${encodeURIComponent(rev)}` : ""),
      data,
      file.content_type,
    );
    rev = written.rev;
    present.add(name);
    added.push(name);
  }
  return { added, rev: added.length > 0 ? rev : undefined };
}
