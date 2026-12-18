import {
  ATTACHMENTS_AUDIT_DB,
  ATTACHMENTS_DB,
  type AttachmentsDoc,
  type AttachmentsRestoreResult,
  bulkGetAttachmentsDocs,
  restoreAttachments,
  RESTORE_USER,
} from "../lib/attachment-restore.js";
import type { Couchdb } from "../lib/couchdb-client.js";
import { loadRecordHistory, uploadTime } from "../lib/record-history.js";
import {
  type EntityConfig,
  getFileFieldsByType,
} from "../lib/entity-config.js";

/** records per `_find` request; only their id and file fields are loaded */
const PAGE_SIZE = 2000;
/** attachment docs per request; only their stubs are loaded, not the files */
const BATCH_SIZE = 1000;

/** a record referencing files in its fields that `app-attachments` does not hold */
export interface RecordWithMissingFiles {
  entityId: string;
  /**
   * the record's doc in `app-attachments`: `deleted` if it was deleted as a whole (then all the
   * record's files are gone), `missing` if there never was one
   */
  attachmentsDoc: "exists" | "deleted" | "missing";
  /** the current rev of the attachments doc (for a deleted one: its deletion) */
  attachmentsRev?: string;
  missingFiles: MissingFile[];
  /** the record's text as the app shows it, if looked up */
  recordText?: string;
}

/** a file a record references but `app-attachments` lacks */
export interface MissingFile {
  /** the record's field, which is also the name of the attachment */
  field: string;
  /** the field's value: the name of the file as it was uploaded */
  fileName: string;
  /**
   * The newest earlier revision of the attachments doc that still holds attachment {@link field} and is
   * still in CouchDB, to copy the file back from; undefined if there is none. Earlier revisions disappear
   * once CouchDB compacts the database shard. The file in that revision may be an older one than
   * {@link fileName}, if the field got a new file whose upload failed.
   */
  recoverableFrom?: string;
  /**
   * When the file was uploaded, from the record's history in `app-audit` (the app saves the record with the
   * file name just before it uploads the file): any backup taken since holds the file. Undefined if not in the
   * change log, e.g. set before auditing started.
   */
  uploadedAt?: string;
}

export interface MissingFilesReport {
  /**
   * by entity type and file field, the number of records referencing a file in it (a non-empty value);
   * lists every file field checked
   */
  referencedFiles: Record<string, Record<string, number>>;
  records: RecordWithMissingFiles[];
  /** the system's change log (`app-audit`) and when it started; undefined if it has none */
  changeLog?: { startedAt?: string };
}

interface AllDocsRow {
  key: string;
  error?: string;
  value?: { rev: string; deleted?: boolean };
  doc?: { _attachments?: Record<string, unknown> } | null;
}

/**
 * Read-only check of every file a record references: for all entity types with fields of dataType
 * `file` or `photo` (from the system's config, plus the built-in ones such as `Note.attachment`),
 * each record with a value in such a field is checked for the attachment `<field>` of its doc in
 * `app-attachments`.
 *
 * For each missing file, the earlier revisions of the attachments doc still in CouchDB are checked for
 * the file ({@link MissingFile.recoverableFrom}).
 *
 * Loads only the ids and file fields of records and the attachment stubs (not the files themselves),
 * in pages, so it stays fast on large systems.
 *
 * @param entityConfig the system's entity config, see `loadEntityConfig`
 * @param onProgress called with a short description of each step
 */
export async function findMissingFiles(
  couchdb: Couchdb,
  entityConfig: EntityConfig,
  onProgress: (step: string) => void = () => {},
): Promise<MissingFilesReport> {
  const referencedFiles: MissingFilesReport["referencedFiles"] = {};
  const records: RecordWithMissingFiles[] = [];

  for (const [entityType, fields] of getFileFieldsByType(entityConfig)) {
    onProgress(`reading ${entityType} records (${fields.join(", ")})`);
    const docs = await findRecordsWithFiles(couchdb, entityType, fields);
    referencedFiles[entityType] = Object.fromEntries(
      fields.map((field) => [
        field,
        docs.filter((doc) => hasValue(doc[field])).length,
      ]),
    );
    if (docs.length === 0) continue;

    onProgress(`checking the files of ${docs.length} ${entityType} record(s)`);
    const attachmentDocs = await getAttachmentDocs(
      couchdb,
      docs.map((doc) => doc._id),
    );
    for (const doc of docs) {
      const row = attachmentDocs.get(doc._id);
      const attachments = row?.doc?._attachments ?? {};
      const missingFiles = fields
        .filter((field) => hasValue(doc[field]) && !attachments[field])
        .map((field) => ({ field, fileName: fileName(doc[field]) }));
      if (missingFiles.length > 0) {
        records.push({
          entityId: doc._id,
          attachmentsDoc: row?.value?.deleted
            ? "deleted"
            : row?.doc
              ? "exists"
              : "missing",
          attachmentsRev: row?.value?.rev,
          missingFiles,
        });
      }
    }
  }

  const withHistory = records.filter((r) => r.attachmentsRev);
  if (withHistory.length > 0) {
    onProgress(`checking recoverability of ${withHistory.length} record(s)`);
    await addRecoverableRevs(couchdb, withHistory);
  }

  let changeLog: MissingFilesReport["changeLog"];
  if (records.length > 0) {
    onProgress(`reading the change history of ${records.length} record(s)`);
    const history = await loadRecordHistory(
      couchdb,
      records.map((r) => r.entityId),
    );
    if (history) {
      changeLog = { startedAt: history.startedAt };
      for (const record of records) {
        const changes = history.changes.get(record.entityId) ?? [];
        for (const file of record.missingFiles) {
          file.uploadedAt = uploadTime(changes, file.field, file.fileName);
        }
      }
    }
  }
  return { referencedFiles, records, changeLog };
}

/**
 * Set {@link MissingFile.recoverableFrom}: the ancestors of the current rev (from its `_revisions`) that
 * are still available, newest first, are searched for the attachment.
 */
async function addRecoverableRevs(
  couchdb: Couchdb,
  records: RecordWithMissingFiles[],
): Promise<void> {
  const current = await bulkGetAttachmentsDocs(
    couchdb,
    records.map((r) => ({ id: r.entityId, rev: r.attachmentsRev })),
    "revs=true",
  );
  const ancestors = current.flatMap(({ _id, _revisions }) =>
    (_revisions?.ids ?? []).slice(1).map((hash, i) => ({
      id: _id,
      rev: `${_revisions!.start - 1 - i}-${hash}`,
    })),
  );
  const available = new Map<string, AttachmentsDoc[]>();
  for (const doc of await bulkGetAttachmentsDocs(couchdb, ancestors)) {
    available.set(doc._id, [...(available.get(doc._id) ?? []), doc]);
  }
  for (const record of records) {
    const revs = (available.get(record.entityId) ?? []).sort(
      (a, b) => parseInt(b._rev!) - parseInt(a._rev!),
    );
    for (const file of record.missingFiles) {
      file.recoverableFrom = revs.find(
        (doc) => doc._attachments?.[file.field],
      )?._rev;
    }
  }
}

/** the records of the type with a value in any of the fields, reduced to these fields */
async function findRecordsWithFiles(
  couchdb: Couchdb,
  entityType: string,
  fields: string[],
): Promise<{ _id: string; [field: string]: unknown }[]> {
  const found: { _id: string; [field: string]: unknown }[] = [];
  let after = `${entityType}:`;
  for (;;) {
    const page = (await couchdb.find({
      selector: {
        _id: { $gt: after, $lt: `${entityType}:\ufff0` },
        $or: fields.map((field) => ({
          [field]: { $exists: true, $nin: [null, ""] },
        })),
      },
      fields: ["_id", ...fields],
      limit: PAGE_SIZE,
    })) as { _id: string; [field: string]: unknown }[];
    // re-check instead of relying on the selector alone
    found.push(...page.filter((doc) => fields.some((f) => hasValue(doc[f]))));
    if (page.length < PAGE_SIZE) return found;
    after = page.reduce((max, doc) => (doc._id > max ? doc._id : max), after);
  }
}

/** the rows of `_all_docs` of `app-attachments` for the given ids, with the attachment stubs */
async function getAttachmentDocs(
  couchdb: Couchdb,
  ids: string[],
): Promise<Map<string, AllDocsRow>> {
  const rows = new Map<string, AllDocsRow>();
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const response = (await couchdb.post(`/${ATTACHMENTS_DB}/_all_docs`, {
      keys: ids.slice(i, i + BATCH_SIZE),
      include_docs: true,
    })) as { rows: AllDocsRow[] };
    for (const row of response.rows) {
      rows.set(row.key, row);
    }
  }
  return rows;
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

/** the field's value, which should be a file name; anything else is shown as it is stored */
function fileName(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** totals of a report */
export function countMissingFiles(report: MissingFilesReport) {
  return {
    referenced: Object.values(report.referencedFiles)
      .flatMap((byField) => Object.values(byField))
      .reduce((sum, n) => sum + n, 0),
    missing: report.records.reduce((sum, r) => sum + r.missingFiles.length, 0),
    recoverable: report.records.reduce(
      (sum, r) => sum + r.missingFiles.filter((f) => f.recoverableFrom).length,
      0,
    ),
    notRecoverableUploadKnown: report.records.reduce(
      (sum, r) =>
        sum +
        r.missingFiles.filter((f) => !f.recoverableFrom && f.uploadedAt).length,
      0,
    ),
    records: report.records.length,
    attachmentsDocDeleted: report.records.filter(
      (r) => r.attachmentsDoc === "deleted",
    ).length,
  };
}

/**
 * Lines describing the missing files per entity type and field, e.g.
 * "Participant › Photo: 3 of 120 file(s) missing".
 */
export function formatMissingFiles(
  report: MissingFilesReport,
  label: (entityType: string) => string,
  fieldLabel: (entityType: string, field: string) => string,
): string[] {
  const lines: string[] = [];
  for (const [entityType, byField] of Object.entries(report.referencedFiles)) {
    for (const [field, referenced] of Object.entries(byField)) {
      const missing = report.records
        .filter((r) => r.entityId.startsWith(`${entityType}:`))
        .flatMap((r) => r.missingFiles.filter((f) => f.field === field));
      if (missing.length > 0) {
        const recoverable = missing.filter((f) => f.recoverableFrom).length;
        lines.push(
          `${label(entityType)} › ${fieldLabel(entityType, field)}: ` +
            `${missing.length} of ${referenced} file(s) missing, ${recoverable} recoverable`,
        );
      }
    }
  }
  const {
    attachmentsDocDeleted,
    missing,
    recoverable,
    notRecoverableUploadKnown,
  } = countMissingFiles(report);
  if (missing > recoverable) {
    lines.push(
      `${missing - recoverable} file(s) not recoverable, upload time known for ${notRecoverableUploadKnown}: ` +
        `a backup taken after the upload holds the file (see --details-file)`,
    );
  }
  if (attachmentsDocDeleted > 0) {
    lines.push(
      `${attachmentsDocDeleted} of these record(s) lost all files: their attachments doc was deleted`,
    );
  }
  return lines;
}

/**
 * One line per record with recoverable files, what `--restore` copies back, e.g.
 * `Participant "Max" (Child:1): Photo "a.jpg" from rev 1-a`.
 */
export function formatRecoverableFiles(
  records: RecordWithMissingFiles[],
  label: (entityType: string) => string,
  fieldLabel: (entityType: string, field: string) => string,
): string[] {
  return records.filter(isRecoverable).map((record) => {
    const entityType = record.entityId.split(":")[0];
    const files = record.missingFiles
      .filter((f) => f.recoverableFrom)
      .map(
        (f) =>
          `${fieldLabel(entityType, f.field)} "${f.fileName}" from rev ${f.recoverableFrom}`,
      );
    return (
      `${label(entityType)} "${record.recordText ?? "?"}" (${record.entityId}): ` +
      files.join(", ")
    );
  });
}

/** the columns of {@link missingFilesRows} */
export const MISSING_FILES_COLUMNS = [
  "Field",
  "Entity type",
  "Record",
  "Record ID",
  "File name",
  "Attachments doc",
  "Recoverable from rev",
  "Uploaded",
];

/** one row per missing file, see {@link MISSING_FILES_COLUMNS} */
export function missingFilesRows(
  records: RecordWithMissingFiles[],
  label: (entityType: string) => string,
  fieldLabel: (entityType: string, field: string) => string,
  changeLog?: MissingFilesReport["changeLog"],
): string[][] {
  const unknownUpload = !changeLog
    ? "unknown (no change log)"
    : changeLog.startedAt
      ? `unknown (not in the change log, which started ${formatTime(changeLog.startedAt)})`
      : "unknown";
  return records.flatMap((record) => {
    const entityType = record.entityId.split(":")[0];
    return record.missingFiles.map((file) => [
      fieldLabel(entityType, file.field),
      label(entityType),
      record.recordText ?? "",
      record.entityId,
      file.fileName,
      record.attachmentsDoc,
      file.recoverableFrom ?? "",
      file.uploadedAt ? formatTime(file.uploadedAt) : unknownUpload,
    ]);
  });
}

function formatTime(iso: string): string {
  return iso.slice(0, 16).replace("T", " ") + " UTC";
}

/** whether `--restore` can copy any of the record's missing files back */
export function isRecoverable(record: RecordWithMissingFiles): boolean {
  return record.missingFiles.some((file) => file.recoverableFrom);
}

/**
 * Copy the recoverable missing files ({@link MissingFile.recoverableFrom}) back into the current
 * attachments doc, as a new revision (which compaction keeps). Files present in the current doc are
 * never overwritten, so newer uploads win and running this again changes nothing.
 *
 * Where `app-attachments-audit` exists, a record is appended for each record that got files back. For an
 * attachments doc that was deleted, it marks that deletion as restored (`restoreOf`).
 */
export async function restoreMissingFiles(
  couchdb: Couchdb,
  records: RecordWithMissingFiles[],
  onProgress: (done: number, total: number) => void = () => {},
): Promise<AttachmentsRestoreResult> {
  const hasAuditLog = await couchdb.databaseExists(ATTACHMENTS_AUDIT_DB);
  return restoreAttachments(
    couchdb,
    records.filter(isRecoverable).map((record) => ({
      entityId: record.entityId,
      record,
      files: record.missingFiles
        .filter((f) => f.recoverableFrom)
        .map((f) => ({ name: f.field, fromRev: f.recoverableFrom! })),
    })),
    ({ record }, { added, current, rev }) =>
      hasAuditLog && added.length > 0
        ? restoreAuditRecord(record, added, current, rev!)
        : undefined,
    onProgress,
  );
}

/**
 * An audit record in the format of the replication-backend's, for the restore of the record's files
 * (the CLI writes to CouchDB directly, so the backend cannot record it).
 */
function restoreAuditRecord(
  record: RecordWithMissingFiles,
  added: string[],
  current: AttachmentsDoc | undefined,
  rev: string,
) {
  const timestamp = new Date().toISOString();
  const fromRevs = [
    ...new Set(
      record.missingFiles
        .filter((f) => added.includes(f.field))
        .map((f) => f.recoverableFrom),
    ),
  ].join(", ");
  return {
    _id: `AuditRecord:${record.entityId}:${timestamp}:${rev}`,
    entityId: record.entityId,
    database: ATTACHMENTS_DB,
    operation: "update",
    rev,
    parentRev: current?._rev,
    timestamp,
    user: RESTORE_USER,
    // the deletion is handled: tools reading the audit log can tell it was restored
    ...(record.attachmentsDoc === "deleted"
      ? { restoreOf: [record.attachmentsRev] }
      : {}),
    comment: `Restored ${added.length} missing file(s) (${added.join(", ")}) from rev ${fromRevs}`,
  };
}
