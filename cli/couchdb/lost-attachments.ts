import {
  ATTACHMENTS_AUDIT_DB as AUDIT_DB,
  ATTACHMENTS_DB,
  type AttachmentsDoc,
  bulkGetAttachmentsDocs as bulkGetDocs,
  restoreAttachments,
  RESTORE_USER,
} from "../lib/attachment-restore.js";
import type { Couchdb } from "../lib/couchdb-client.js";
import {
  type EntityConfig,
  getFileFields,
  loadEntityConfig,
} from "../lib/entity-config.js";
import { loadRecordHistory, uploadTime } from "../lib/record-history.js";

const BATCH_SIZE = 1000;
/** records with their content are bigger than attachment stubs */
const ENTITY_BATCH_SIZE = 500;

/**
 * An `app-attachments` doc that was deleted as a whole although its entity in
 * `app` still exists, i.e. all files of that record were lost.
 *
 * Attachment docs are only meant to be deleted together with their entity.
 * A deletion while the entity lives on is what clients did after purging a
 * record locally (see Aam-Digital/internal#430).
 */
export interface LostAttachments {
  entityId: string;
  /** rev written by the deletion */
  deletedRev: string;
  /** when and by whom, if the deletion was recorded in `app-attachments-audit` */
  deletedAt?: string;
  deletedBy?: string;
  /** whether the attachments doc has been created again since (e.g. new upload) */
  attachmentsDocExists: boolean;
  /**
   * whether all files the record references now are present again (re-uploaded or restored),
   * or the record references none anymore
   */
  resolved: boolean;
  /**
   * the files the record references (its fields of dataType `file` or `photo`) that are not in the
   * current attachments doc; undefined if the entity type has no such fields in its config, then the
   * revision before the deletion decides whether the record is {@link resolved}
   */
  missingFields?: MissingFile[];
  /**
   * Whether the revision before the deletion is still in CouchDB
   * (it is gone once the database shard has been compacted).
   * This and the following details are only looked up for records not {@link resolved}.
   */
  recoverable?: boolean;
  /** the rev holding the files before the deletion */
  previousRev?: string;
  /**
   * conflicting revisions of the record in `app`: other versions of its data than the one the app
   * shows (left out if there are none)
   */
  recordConflicts?: string[];
  /**
   * For records not recoverable: the changes to the record in `app-audit` from the deletion of its files
   * on, oldest first; undefined if not checked (no `app-audit` or deletion time unknown)
   */
  recordChangesSinceAttachmentDeletion?: RecordChange[];
  /**
   * For records not recoverable: when the change log (`app-audit`) started, i.e. the time of its
   * oldest record. Changes and uploads before are not in it.
   */
  changeLogStartedAt?: string;
  /** the record's text as the app shows it (only with `--details`) */
  recordText?: string;
  /** file names in {@link previousRev}, if recoverable */
  files?: string[];
  /**
   * of {@link files}, those `--restore` copies back: not in the current attachments doc and,
   * where known, referenced by the record ({@link missingFields})
   */
  missingFiles?: string[];
  /**
   * whether a restore of this deletion is recorded in `app-attachments-audit`
   * (undefined if the system has no such audit log); `--restore` adds a record where it is not
   */
  restoreDocumented?: boolean;
}

/** a change to a record, from `app-audit` */
export interface RecordChange {
  at: string;
  by?: string;
}

/** a file the record references but the attachments doc lacks */
export interface MissingFile {
  /** the record's field, which is also the name of the attachment */
  field: string;
  /** the field's value: the name of the file as it was uploaded */
  fileName: string;
  /**
   * For records not recoverable: when the field got this file name, from `app-audit` (the app saves
   * the record just before it uploads the file). A backup taken between this and the deletion holds
   * the file. Undefined if the audit log has no such change (e.g. set before auditing started).
   */
  uploadedAt?: string;
}

interface Deletion {
  entityId: string;
  rev: string;
  parentRev?: string;
  timestamp?: string;
  user?: string;
}

interface ChangesResponse<D = unknown> {
  results: {
    id: string;
    deleted?: boolean;
    changes: { rev: string }[];
    doc?: D;
  }[];
}

interface EntityDoc {
  _id: string;
  _deleted?: boolean;
  [field: string]: unknown;
}

/** a record of `app-attachments-audit` */
interface AuditRecord {
  entityId: string;
  operation: string;
  /** deleted revs whose restore this record documents (written by this CLI) */
  restoreOf?: string[];
  rev?: string;
  /** jsondiffpatch delta from the previous revision; for a `baseline` the whole doc */
  diff?: unknown;
  parentRev?: string;
  timestamp: string;
  user?: { id?: string; name?: string };
}

/**
 * Read-only scan for attachments deleted while their entity still exists.
 *
 * Deletions are taken from the tombstones in `app-attachments` and, where it
 * exists, from the `delete` records of `app-attachments-audit` (which also
 * covers attachment docs that were created again after the deletion).
 *
 * Needs a fixed number of requests per database, independent of the number
 * of records found, so it stays fast on large systems.
 *
 * @param onProgress called with a short description of each step
 */
export async function findLostAttachments(
  couchdb: Couchdb,
  onProgress: (step: string) => void = () => {},
): Promise<LostAttachments[]> {
  onProgress("reading audit log");
  const audit = await getAuditRecords(couchdb);
  onProgress("reading deleted attachments");
  const deletions = mergeDeletions([
    ...audit.deletions,
    ...(await getTombstones(couchdb)),
  ]);
  if (deletions.length === 0) {
    return [];
  }

  onProgress(`checking ${deletions.length} deletion(s) against records`);
  const entityIds = [...new Set(deletions.map((d) => d.entityId))];
  const entities = await getLiveEntities(couchdb, entityIds);
  const affected = deletions.filter((d) => entities.has(d.entityId));
  if (affected.length === 0) {
    return [];
  }

  onProgress(`checking the files of ${affected.length} record(s)`);
  const entityConfig = await loadEntityConfig(couchdb);
  const currentDocs = byId(
    await bulkGetDocs(
      couchdb,
      [...new Set(affected.map((d) => d.entityId))].map((id) => ({ id })),
    ),
  );
  const records = affected.map((deletion) => {
    const current = currentDocs.get(deletion.entityId);
    const live = !!current && !current._deleted;
    const entity = entities.get(deletion.entityId)!;
    const missingFields = getMissingFields(
      entityConfig,
      entity,
      live ? (current._attachments ?? {}) : {},
    );
    const conflicts = entity._conflicts as string[] | undefined;
    return {
      deletion,
      currentFiles: live ? (current._attachments ?? {}) : {},
      record: {
        entityId: deletion.entityId,
        deletedRev: deletion.rev,
        deletedAt: deletion.timestamp,
        deletedBy: deletion.user,
        attachmentsDocExists: live,
        resolved: missingFields?.length === 0,
        missingFields,
        restoreDocumented: audit.restored?.has(
          `${deletion.entityId}@${deletion.rev}`,
        ),
        ...(conflicts?.length ? { recordConflicts: conflicts } : {}),
      } as LostAttachments,
    };
  });

  const open = records.filter(({ record }) => !record.resolved);
  if (open.length > 0) {
    onProgress(`checking recoverability of ${open.length} record(s)`);
    const openDeletions = open.map(({ deletion }) => deletion);
    await addMissingParentRevs(couchdb, openDeletions);
    const previousDocs = byId(
      await bulkGetDocs(
        couchdb,
        openDeletions
          .filter((d) => d.parentRev)
          .map((d) => ({ id: d.entityId, rev: d.parentRev })),
      ),
      true,
    );
    for (const { deletion, record, currentFiles } of open) {
      const previous = previousDocs.get(
        `${deletion.entityId}@${deletion.parentRev}`,
      );
      record.recoverable = !!previous;
      record.previousRev = deletion.parentRev;
      if (!previous) continue;
      const files = Object.keys(previous._attachments ?? {});
      const missing = files.filter((name) => !currentFiles[name]);
      record.files = files;
      if (record.missingFields) {
        const referenced = record.missingFields.map((f) => f.field);
        record.missingFiles = missing.filter((name) =>
          referenced.includes(name),
        );
      } else {
        // the record's file fields are unknown: judge by the revision before the deletion
        record.missingFiles = missing;
        record.resolved = missing.length === 0;
      }
    }

    const unrecoverable = open
      .map(({ record }) => record)
      .filter(isUnrecoverable);
    if (unrecoverable.length > 0) {
      onProgress(
        `reading the change history of ${unrecoverable.length} unrecoverable record(s)`,
      );
      await addRecordHistory(couchdb, unrecoverable);
    }
  }

  return records
    .map(({ record }) => record)
    .sort((a, b) => (a.deletedAt ?? "").localeCompare(b.deletedAt ?? ""));
}

/**
 * The files the entity references in its file fields that are not among the given attachments,
 * or undefined if its type has no file fields configured.
 */
function getMissingFields(
  entityConfig: EntityConfig,
  entity: EntityDoc,
  attachments: Record<string, unknown>,
): MissingFile[] | undefined {
  const fields = getFileFields(entityConfig, entity._id.split(":")[0]);
  if (fields.length === 0) return undefined;
  return fields
    .filter((field) => entity[field] && !attachments[field])
    .map((field) => ({ field, fileName: String(entity[field]) }));
}

async function getTombstones(couchdb: Couchdb): Promise<Deletion[]> {
  const changes = await couchdb.get<ChangesResponse>(
    `/${ATTACHMENTS_DB}/_changes`,
  );
  return changes.results
    .filter((change) => change.deleted && !change.id.startsWith("_"))
    .map((change) => ({ entityId: change.id, rev: change.changes[0].rev }));
}

/**
 * The server filters the audit log in a single pass (no index needed),
 * returning only the few `delete` records and the restore records of this CLI.
 */
async function getAuditRecords(
  couchdb: Couchdb,
): Promise<{ deletions: Deletion[]; restored?: Set<string> }> {
  const deletions: Deletion[] = [];
  if (!(await couchdb.databaseExists(AUDIT_DB))) {
    return { deletions };
  }
  const restored = new Set<string>();
  const changes = (await couchdb.post(
    `/${AUDIT_DB}/_changes?filter=_selector&include_docs=true`,
    {
      selector: {
        $or: [{ operation: "delete" }, { restoreOf: { $exists: true } }],
      },
    },
  )) as ChangesResponse<AuditRecord>;
  for (const { doc: record } of changes.results) {
    if (!record) continue;
    for (const rev of record.restoreOf ?? []) {
      restored.add(`${record.entityId}@${rev}`);
    }
    if (record.operation === "delete" && record.rev) {
      deletions.push({
        entityId: record.entityId,
        rev: record.rev,
        parentRev: record.parentRev,
        timestamp: record.timestamp,
        user: record.user?.name ?? record.user?.id,
      });
    }
  }
  return { deletions, restored };
}

/**
 * From the records' history in `app-audit`, set
 * - {@link MissingFile.uploadedAt} of their missing files: the latest change that set the file's field to
 *   its file name. The app saves the record with the new file name and syncs it right before it uploads
 *   the file, while the upload itself is not in any audit log.
 * - {@link LostAttachments.recordChangesSinceAttachmentDeletion}, to tell whether the record's data was changed
 *   since its files were deleted.
 */
async function addRecordHistory(
  couchdb: Couchdb,
  records: LostAttachments[],
): Promise<void> {
  const history = await loadRecordHistory(
    couchdb,
    records.map((r) => r.entityId),
  );
  if (!history) return;
  for (const record of records) {
    record.changeLogStartedAt = history.startedAt;
    const changes = history.changes.get(record.entityId) ?? [];
    if (record.deletedAt) {
      record.recordChangesSinceAttachmentDeletion = changes
        .filter(
          (c) => c.operation !== "baseline" && c.timestamp >= record.deletedAt!,
        )
        .map((c) => ({ at: c.timestamp, by: c.user?.name ?? c.user?.id }))
        .sort((a, b) => a.at.localeCompare(b.at));
    }
    for (const file of record.missingFields ?? []) {
      file.uploadedAt = uploadTime(changes, file.field, file.fileName);
    }
  }
}

/** one entry per deletion; earlier entries (with audit details) win */
function mergeDeletions(deletions: Deletion[]): Deletion[] {
  const byRev = new Map<string, Deletion>();
  for (const deletion of deletions) {
    const key = `${deletion.entityId}@${deletion.rev}`;
    if (!byRev.has(key)) {
      byRev.set(key, deletion);
    }
  }
  return [...byRev.values()];
}

/** the docs of the given ids in `app` that exist and are not deleted, with their `_conflicts` */
async function getLiveEntities(
  couchdb: Couchdb,
  ids: string[],
): Promise<Map<string, EntityDoc>> {
  const docs = new Map<string, EntityDoc>();
  for (let i = 0; i < ids.length; i += ENTITY_BATCH_SIZE) {
    const response = (await couchdb.post("/app/_all_docs", {
      keys: ids.slice(i, i + ENTITY_BATCH_SIZE),
      include_docs: true,
      conflicts: true,
    })) as { rows: { key: string; doc?: EntityDoc | null }[] };
    for (const { key, doc } of response.rows) {
      if (doc && !doc._deleted) docs.set(key, doc);
    }
  }
  return docs;
}

/** tombstones without an audit record: derive the parent from the rev history */
async function addMissingParentRevs(
  couchdb: Couchdb,
  deletions: Deletion[],
): Promise<void> {
  const withoutParent = deletions.filter((d) => !d.parentRev);
  const tombstones = byId(
    await bulkGetDocs(
      couchdb,
      withoutParent.map((d) => ({ id: d.entityId, rev: d.rev })),
      "revs=true",
    ),
    true,
  );
  for (const deletion of withoutParent) {
    const revisions = tombstones.get(
      `${deletion.entityId}@${deletion.rev}`,
    )?._revisions;
    if (revisions && revisions.ids.length > 1) {
      deletion.parentRev = `${revisions.start - 1}-${revisions.ids[1]}`;
    }
  }
}

/** docs keyed by id, or by `<id>@<rev>` */
function byId(
  docs: AttachmentsDoc[],
  withRev = false,
): Map<string, AttachmentsDoc> {
  return new Map(
    docs.map((doc) => [withRev ? `${doc._id}@${doc._rev}` : doc._id, doc]),
  );
}

/** whether `--restore` can copy files back into this record from the revision before the deletion */
export function needsRestore(record: LostAttachments): boolean {
  return (
    !record.resolved && !!record.recoverable && !!record.missingFiles?.length
  );
}

/** whether files of this record are still missing and CouchDB has no copy of them */
export function isUnrecoverable(record: LostAttachments): boolean {
  return !record.resolved && !needsRestore(record);
}

/** how many records are in which state */
export function countLostAttachments(lost: LostAttachments[]) {
  return {
    lost: lost.length,
    resolved: lost.filter((r) => r.resolved).length,
    missingRecoverable: lost.filter(needsRestore).length,
    notRecoverable: lost.filter(isUnrecoverable).length,
  };
}

/**
 * Human-readable summary of the records whose files are still missing (resolved ones are only
 * counted, see {@link countLostAttachments}): their deletions grouped by day and user (with the
 * affected record types), every record that can be restored, and for the others from when a backup
 * holds their files.
 */
export function formatLostAttachments(lost: LostAttachments[]): string[] {
  const open = lost.filter((r) => !r.resolved);
  const groups = new Map<string, Map<string, number>>();
  for (const record of open) {
    const key = `${record.deletedAt?.slice(0, 10) ?? "unknown date"}  ${record.deletedBy ?? "unknown user"}`;
    const types = groups.get(key) ?? new Map<string, number>();
    const type = record.entityId.split(":")[0];
    types.set(type, (types.get(type) ?? 0) + 1);
    groups.set(key, types);
  }

  const lines: string[] = [];
  for (const [key, types] of groups) {
    const total = [...types.values()].reduce((a, b) => a + b, 0);
    const byType = [...types].map(([type, n]) => `${n} ${type}`).join(", ");
    lines.push(`${key}: ${total} record(s) (${byType})`);
  }

  const restorable = open.filter(needsRestore);
  if (restorable.length > 0) {
    lines.push("files missing, still recoverable:");
    for (const record of restorable) {
      lines.push(
        `  ${record.entityId}  rev ${record.previousRev}  files: ${formatMissingFiles(record)}`,
      );
    }
  }
  const unrecoverable = open.filter(isUnrecoverable);
  const changeLogStartedAt = unrecoverable.find(
    (r) => r.changeLogStartedAt,
  )?.changeLogStartedAt;
  if (changeLogStartedAt) {
    lines.push(
      `change log (app-audit) since ${changeLogStartedAt.slice(0, 10)}`,
    );
  }
  lines.push(...formatBackupWindows(unrecoverable));
  return lines;
}

/** the missing files with the names they were uploaded with, e.g. `photo "me.jpg", consent "c.pdf"` */
function formatMissingFiles(record: LostAttachments): string {
  if (!record.missingFields) {
    return record.missingFiles?.join(", ") || "unknown";
  }
  return record.missingFields
    .map(({ field, fileName }) => `${field} "${fileName}"`)
    .join(", ");
}

/**
 * For records not recoverable from CouchDB, per deletion day: from which
 * time a backup holds their files.
 */
function formatBackupWindows(unrecoverable: LostAttachments[]): string[] {
  const byDay = new Map<string, LostAttachments[]>();
  for (const record of unrecoverable) {
    const day = record.deletedAt?.slice(0, 10) ?? "unknown date";
    byDay.set(day, [...(byDay.get(day) ?? []), record]);
  }

  const lines: string[] = [];
  for (const [day, records] of byDay) {
    const deletedFrom = records
      .map((r) => r.deletedAt)
      .filter((at): at is string => !!at)
      .sort()[0];
    lines.push(
      `not recoverable, deleted ${day}` +
        (deletedFrom ? ` (from ${formatTime(deletedFrom)})` : "") +
        `: ${records.length} record(s)`,
    );

    const files = records.flatMap(unrecoverableFiles);
    const uploadedAt = files
      .map((f) => f.uploadedAt)
      .filter((at): at is string => !!at)
      .sort();
    if (uploadedAt.length > 0) {
      const last = uploadedAt[uploadedAt.length - 1];
      lines.push(
        !deletedFrom || last < deletedFrom
          ? `  ${uploadedAt.length} file(s) uploaded at known times: a backup from between ${formatTime(last)}` +
              (deletedFrom ? ` and ${formatTime(deletedFrom)}` : "") +
              " holds them"
          : `  ${uploadedAt.length} file(s) uploaded at known times, the last at ${formatTime(last)}, after the first deletion: ` +
              "no single backup holds all of them (see --details-file for each file's upload time)",
      );
    }
    const unknown = files.length - uploadedAt.length;
    if (unknown > 0) {
      lines.push(
        `  ${unknown} file(s) with unknown upload time (not in the audit log): the last backup before the deletion should hold them`,
      );
    }
  }
  return lines;
}

/**
 * The missing files of a record not recoverable, as far as known: without file fields in the config,
 * only the attachment names (= field names) may be known, or nothing (then one entry without details).
 */
function unrecoverableFiles(record: LostAttachments): Partial<MissingFile>[] {
  const files: Partial<MissingFile>[] =
    record.missingFields ??
    (record.missingFiles ?? []).map((field) => ({ field }));
  return files.length > 0 ? files : [{}];
}

/** The columns of {@link unrecoverableDetailsRows} */
export const UNRECOVERABLE_DETAILS_COLUMNS = [
  "Field",
  "Type",
  "Record",
  "ID",
  "Missing file",
  "Uploaded",
  "Files deleted",
  "Record data",
  "Link",
];

/** how the details rows name and link records, e.g. with the labels of the system's config */
export interface DetailsLabels {
  /** the label of an entity type, e.g. "Participant" for `Child` */
  label?: (entityType: string) => string;
  fieldLabel?: (entityType: string, field: string) => string;
  /** the link into the app to the record, if any */
  link?: (entityId: string) => string | undefined;
}

/**
 * One row of cells ({@link UNRECOVERABLE_DETAILS_COLUMNS}) per missing file of the records whose files
 * are not recoverable (one row with "?" as file for a record whose files are unknown):
 * the affected field and the record first, the file's history (upload, deletion), the state of the
 * record's data and the link to it last.
 */
export function unrecoverableDetailsRows(
  unrecoverable: LostAttachments[],
  {
    label = (type) => type,
    fieldLabel = (_, field) => field,
    link = () => undefined,
  }: DetailsLabels = {},
): string[][] {
  return unrecoverable.flatMap((record) => {
    const type = record.entityId.split(":")[0];
    const deleted =
      `files deleted ${record.deletedAt ? formatTime(record.deletedAt) : "at an unknown time"}` +
      ` by ${record.deletedBy ?? "an unknown user"}`;
    const unknownUpload = record.changeLogStartedAt
      ? `uploaded at an unknown time (not in the change log, which started ${record.changeLogStartedAt.slice(0, 10)})`
      : "uploaded at an unknown time";
    const recordData = formatRecordData(record);
    const recordLink = link(record.entityId) ?? "";
    return unrecoverableFiles(record).map(({ field, fileName, uploadedAt }) => [
      field ? fieldLabel(type, field) : "unknown field",
      label(type),
      record.recordText ?? "?",
      record.entityId,
      fileName ?? "?",
      uploadedAt ? `uploaded ${formatTime(uploadedAt)}` : unknownUpload,
      deleted,
      recordData,
      recordLink,
    ]);
  });
}

/**
 * Whether the record's data is still there and untouched since its files were deleted, as far as
 * checked: its changes in `app-audit` since the attachment deletion and its conflicting versions in `app`.
 */
function formatRecordData(record: LostAttachments): string {
  const changes = record.recordChangesSinceAttachmentDeletion;
  const last = changes?.[changes.length - 1];
  // the change log cannot tell about changes before it started
  const since =
    record.changeLogStartedAt &&
    record.deletedAt &&
    record.changeLogStartedAt > record.deletedAt
      ? `since the change log started ${record.changeLogStartedAt.slice(0, 10)} (after the attachment deletion)`
      : "since the attachment deletion";
  const history = !record.deletedAt
    ? "changes not checked (attachment deletion time unknown)"
    : !changes
      ? "changes not checked (no change log)"
      : !last
        ? `unchanged ${since}`
        : `changed ${changes.length} time(s) ${since}, last ${formatTime(last.at)} by ${last.by ?? "an unknown user"}`;
  const conflicts = record.recordConflicts?.length
    ? `${record.recordConflicts.length} conflicting version(s)`
    : "no conflicts";
  return `present, ${history}, ${conflicts}`;
}

function formatTime(iso: string): string {
  return iso.slice(0, 16).replace("T", " ") + " UTC";
}

export interface RestoreResult {
  /** records that got files back */
  restored: string[];
  /** records whose files are all present already (e.g. restored before) */
  unchanged: string[];
  failed: { entityId: string; error: string }[];
  /** restore records added to `app-attachments-audit` */
  auditRecords: number;
}

interface WriteResult {
  id: string;
  ok?: boolean;
  rev?: string;
  error?: string;
  reason?: string;
}

/**
 * Save the {@link LostAttachments.missingFiles} of the revision before each deletion back into the
 * current attachments doc, as a new revision (which compaction keeps). Records already
 * {@link LostAttachments.resolved} are skipped.
 *
 * Files present in the current doc are never overwritten, so newer uploads
 * win and running this again changes nothing.
 *
 * Where `app-attachments-audit` exists (see {@link LostAttachments.restoreDocumented}),
 * every handled deletion without a recorded restore gets one record appended (existing records are
 * never changed), also if its files turn out to be back already, so the log tells what happened.
 */
export async function restoreLostAttachments(
  couchdb: Couchdb,
  lost: LostAttachments[],
  onProgress: (done: number, total: number) => void = () => {},
): Promise<RestoreResult> {
  const byEntity = new Map<string, LostAttachments[]>();
  for (const record of lost) {
    if (!record.resolved && record.recoverable && record.previousRev) {
      byEntity.set(record.entityId, [
        ...(byEntity.get(record.entityId) ?? []),
        record,
      ]);
    }
  }

  const result = await restoreAttachments(
    couchdb,
    [...byEntity].map(([entityId, deletions]) => {
      const names = [
        ...new Set(deletions.flatMap((r) => r.missingFiles ?? [])),
      ];
      return {
        entityId,
        deletions,
        // the missing files of all deletions, from each revision before a deletion that holds them
        files: deletions
          .filter((r) => r.missingFiles?.length)
          .flatMap((r) =>
            names.map((name) => ({ name, fromRev: r.previousRev! })),
          ),
      };
    }),
    ({ entityId, deletions }, { added, current, rev, unavailable }) => {
      // documented once the files are back, on a rerun
      if (unavailable.length > 0 && added.length === 0) return undefined;
      const undocumented = deletions.filter(
        (r) => r.restoreDocumented === false,
      );
      return undocumented.length > 0
        ? restoreAuditRecord(
            entityId,
            undocumented,
            added,
            current,
            rev ? { id: entityId, ok: true, rev } : undefined,
          )
        : undefined;
    },
    onProgress,
  );
  return {
    ...result,
    restored: result.restored.map((r) => r.entityId),
  };
}

/**
 * An audit record in the format of the replication-backend's, for the restore
 * of the given deletions (the CLI writes to CouchDB directly, so the backend
 * cannot record it). Its `restoreOf` marks these deletions as handled.
 */
function restoreAuditRecord(
  entityId: string,
  deletions: LostAttachments[],
  added: string[],
  current: AttachmentsDoc | undefined,
  written: WriteResult | undefined,
) {
  const timestamp = new Date().toISOString();
  const rev = written?.rev ?? current?._rev;
  const fromRevs = deletions.map((d) => d.previousRev).join(", ");
  const comment =
    added.length > 0
      ? `Restored ${added.length} file(s) (${added.join(", ")}) lost by an unintended deletion (Aam-Digital/internal#430) from rev ${fromRevs}`
      : deletions.every((d) => !d.files?.length)
        ? `The revision before the deletion (rev ${fromRevs}) held no files; nothing to restore`
        : `Files of rev ${fromRevs} already present again (restored earlier or re-uploaded); nothing changed`;
  return {
    _id: `AuditRecord:${entityId}:${timestamp}:${rev ?? "na"}`,
    entityId,
    database: ATTACHMENTS_DB,
    operation: "update",
    rev,
    ...(written ? { parentRev: current?._rev } : {}),
    timestamp,
    user: RESTORE_USER,
    restoreOf: deletions.map((d) => d.deletedRev),
    comment,
  };
}
