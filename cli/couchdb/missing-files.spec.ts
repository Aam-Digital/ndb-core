import { describe, expect, it, vi } from "vitest";
import type { Couchdb } from "../lib/couchdb-client.js";
import type { EntityConfig } from "../lib/entity-config.js";
import {
  findMissingFiles,
  formatMissingFiles,
  formatRecoverableFiles,
  missingFilesRows,
  type RecordWithMissingFiles,
  restoreMissingFiles,
} from "./missing-files.js";

/** a `Child` has the file fields `photo` and `consent`; `Note.attachment` is built in */
const entityConfig: EntityConfig = {
  Child: {
    attributes: {
      name: { dataType: "string" },
      photo: { dataType: "photo" },
      consent: { dataType: "file" },
    },
  },
  School: { attributes: { name: { dataType: "string" } } },
};

type Doc = { _id: string; [field: string]: unknown };

/**
 * the revisions of an attachments doc, oldest first (rev `<n>-r<n>`): the files it holds, whether it
 * is the deletion and whether compaction removed it (the current revision is never removed)
 */
type History = { files?: string[]; deleted?: true; compacted?: true }[];

const stubs = (files: string[] = []) =>
  Object.fromEntries(files.map((f) => [f, { stub: true }]));

/**
 * in-memory stand-in for `_find` on `app` (id range, limit and fields only: the code re-checks
 * the values itself) and `_all_docs` and `_bulk_get` of `app-attachments`
 */
function makeStubCouchdb(
  records: Doc[],
  attachmentDocs: Record<string, History>,
  /** records in `app-audit`; undefined if the system has no change log */
  changeLog?: { entityId: string; [key: string]: unknown }[],
) {
  const find = vi.fn(async (query: any) => {
    const { $gt, $lt } = query.selector._id;
    return records
      .filter((r) => r._id > $gt && r._id < $lt)
      .sort((a, b) => a._id.localeCompare(b._id))
      .slice(0, query.limit)
      .map((r) =>
        Object.fromEntries(query.fields.map((f: string) => [f, r[f]])),
      );
  });

  const allDocs = (keys: string[]) => ({
    rows: keys.map((key) => {
      const history = attachmentDocs[key];
      if (!history) return { key, error: "not_found" };
      const rev = `${history.length}-r${history.length}`;
      const current = history[history.length - 1];
      return current.deleted
        ? { key, id: key, value: { rev, deleted: true }, doc: null }
        : {
            key,
            id: key,
            value: { rev },
            doc: { _id: key, _rev: rev, _attachments: stubs(current.files) },
          };
    }),
  });

  const bulkGet = (docs: { id: string; rev: string }[], revs: boolean) => ({
    results: docs.map(({ id, rev }) => {
      const history = attachmentDocs[id] ?? [];
      const n = parseInt(rev);
      const entry = history[n - 1];
      if (!entry || (entry.compacted && n < history.length)) {
        return { id, docs: [{ error: { id, rev, error: "not_found" } }] };
      }
      const doc = {
        _id: id,
        _rev: rev,
        ...(entry.deleted ? { _deleted: true } : {}),
        _attachments: stubs(entry.files),
        ...(revs
          ? {
              _revisions: {
                start: n,
                ids: Array.from({ length: n }, (_, i) => `r${n - i}`),
              },
            }
          : {}),
      };
      return { id, docs: [{ ok: doc }] };
    }),
  });

  const post = vi.fn(async (path: string, body: any) => {
    if (path === "/app-attachments/_all_docs") return allDocs(body.keys);
    if (path === "/app-audit/_all_docs/queries") {
      return {
        results: body.queries.map(({ startkey }: { startkey: string }) => ({
          rows: (changeLog ?? [])
            .filter((c) => startkey === `AuditRecord:${c.entityId}:`)
            .map((doc) => ({ doc })),
        })),
      };
    }
    expect(path).toMatch(/^\/app-attachments\/_bulk_get/);
    return bulkGet(body.docs, path.includes("revs=true"));
  });
  const databaseExists = vi.fn(
    async (db: string) => db === "app-audit" && !!changeLog,
  );
  const get = vi.fn(async (path: string) => {
    expect(path).toMatch(/^\/app-audit\/_changes/);
    return { results: (changeLog ?? []).map((doc) => ({ doc })) };
  });
  return { find, post, databaseExists, get } as unknown as Couchdb;
}

describe("findMissingFiles", () => {
  it.each<[string, Doc, Record<string, History>, unknown]>([
    [
      "all referenced files present",
      { _id: "Child:1", photo: "a.jpg", consent: "b.pdf" },
      { "Child:1": [{ files: ["photo", "consent"] }] },
      [],
    ],
    [
      "empty file fields",
      { _id: "Child:1", name: "x", photo: "", consent: null },
      {},
      [],
    ],
    [
      "an attachment missing from the doc, held by an earlier revision",
      { _id: "Child:1", photo: "a.jpg", consent: "b.pdf" },
      { "Child:1": [{ files: ["photo", "consent"] }, { files: ["photo"] }] },
      [
        {
          entityId: "Child:1",
          attachmentsDoc: "exists",
          attachmentsRev: "2-r2",
          missingFiles: [
            { field: "consent", fileName: "b.pdf", recoverableFrom: "1-r1" },
          ],
        },
      ],
    ],
    [
      "the attachments doc deleted, the revision before still available",
      { _id: "Child:1", photo: "a.jpg" },
      { "Child:1": [{ files: ["photo"] }, { deleted: true }] },
      [
        {
          entityId: "Child:1",
          attachmentsDoc: "deleted",
          attachmentsRev: "2-r2",
          missingFiles: [
            { field: "photo", fileName: "a.jpg", recoverableFrom: "1-r1" },
          ],
        },
      ],
    ],
    [
      "the earlier revisions compacted",
      { _id: "Child:1", photo: "a.jpg" },
      { "Child:1": [{ files: ["photo"], compacted: true }, { deleted: true }] },
      [
        {
          entityId: "Child:1",
          attachmentsDoc: "deleted",
          attachmentsRev: "2-r2",
          missingFiles: [{ field: "photo", fileName: "a.jpg" }],
        },
      ],
    ],
    [
      "several earlier revisions holding the file (the newest wins)",
      { _id: "Child:1", photo: "a.jpg" },
      {
        "Child:1": [{ files: ["photo"] }, { files: ["photo"] }, { files: [] }],
      },
      [
        {
          entityId: "Child:1",
          attachmentsDoc: "exists",
          attachmentsRev: "3-r3",
          missingFiles: [
            { field: "photo", fileName: "a.jpg", recoverableFrom: "2-r2" },
          ],
        },
      ],
    ],
    [
      "no attachments doc",
      { _id: "Note:1", attachment: "c.pdf" },
      {},
      [
        {
          entityId: "Note:1",
          attachmentsDoc: "missing",
          missingFiles: [{ field: "attachment", fileName: "c.pdf" }],
        },
      ],
    ],
  ])(
    "reports missing files and where to recover them from: %s",
    async (_, record, attachmentDocs, expected) => {
      const couchdb = makeStubCouchdb([record], attachmentDocs);

      const report = await findMissingFiles(couchdb, entityConfig);

      expect(report.records).toEqual(expected);
    },
  );

  it("counts referenced files per field of every type with file fields, built-in ones included", async () => {
    const couchdb = makeStubCouchdb(
      [
        { _id: "Child:1", photo: "a.jpg" },
        { _id: "Child:2", photo: "b.jpg", consent: "c.pdf" },
        { _id: "Child:3", name: "no files" },
        { _id: "Note:1", attachment: "d.pdf" },
      ],
      {},
    );

    const report = await findMissingFiles(couchdb, entityConfig);

    expect(report.referencedFiles).toEqual({
      Child: { photo: 2, consent: 1 },
      Note: { attachment: 1 },
      SiteSettings: { logo: 0 },
      PublicFormConfig: { logo: 0 },
    });
  });

  it("dates each missing file by the change in app-audit that set its field to its name", async () => {
    const couchdb = makeStubCouchdb(
      [{ _id: "Child:1", photo: "a.jpg", consent: "b.pdf" }],
      {},
      [
        {
          entityId: "Child:1",
          operation: "create",
          diff: [{ photo: "a.jpg" }],
          timestamp: "2026-11-01T10:00:00.000Z",
        },
      ],
    );

    const report = await findMissingFiles(couchdb, entityConfig);

    expect(report.changeLog).toEqual({
      startedAt: "2026-11-01T10:00:00.000Z",
    });
    expect(report.records[0].missingFiles).toEqual([
      expect.objectContaining({
        field: "photo",
        uploadedAt: "2026-11-01T10:00:00.000Z",
      }),
      expect.objectContaining({ field: "consent", uploadedAt: undefined }),
    ]);
  });

  it("reads the records of a type across several pages", async () => {
    const records = Array.from({ length: 2500 }, (_, i) => ({
      _id: `Note:${String(i).padStart(4, "0")}`,
      attachment: `${i}.pdf`,
    }));
    const couchdb = makeStubCouchdb(records, {});

    const report = await findMissingFiles(couchdb, entityConfig);

    expect(report.records).toHaveLength(2500);
    expect(new Set(report.records.map((r) => r.entityId)).size).toBe(2500);
  });
});

describe("formatting missing files", () => {
  const report = {
    referencedFiles: { Child: { photo: 5, consent: 2 } },
    records: [
      {
        entityId: "Child:1",
        attachmentsDoc: "deleted" as const,
        recordText: "Max",
        missingFiles: [
          { field: "photo", fileName: "a.jpg", recoverableFrom: "1-x" },
          {
            field: "consent",
            fileName: "b.pdf",
            uploadedAt: "2026-11-01T10:00:00.000Z",
          },
        ],
      },
      {
        entityId: "Child:2",
        attachmentsDoc: "exists" as const,
        missingFiles: [{ field: "photo", fileName: "c.jpg" }],
      },
    ],
  };
  const label = (type: string) => (type === "Child" ? "Participant" : type);
  const fieldLabel = (_: string, field: string) => field.toUpperCase();

  it("summarizes per field and counts the records whose attachments doc was deleted", () => {
    expect(formatMissingFiles(report, label, fieldLabel)).toEqual([
      "Participant › PHOTO: 2 of 5 file(s) missing, 1 recoverable",
      "Participant › CONSENT: 1 of 2 file(s) missing, 0 recoverable",
      "2 file(s) not recoverable, upload time known for 1: a backup taken after the upload holds the file (see --details-file)",
      "1 of these record(s) lost all files: their attachments doc was deleted",
    ]);
  });

  it("lists the files --restore copies back, per record", () => {
    expect(formatRecoverableFiles(report.records, label, fieldLabel)).toEqual([
      'Participant "Max" (Child:1): PHOTO "a.jpg" from rev 1-x',
    ]);
  });

  it("lists one row per missing file, with its upload time as far as known", () => {
    const changeLog = { startedAt: "2026-08-14T10:00:00.000Z" };
    expect(
      missingFilesRows(report.records, label, fieldLabel, changeLog),
    ).toEqual([
      [
        "PHOTO",
        "Participant",
        "Max",
        "Child:1",
        "a.jpg",
        "deleted",
        "1-x",
        "unknown (not in the change log, which started 2026-08-14 10:00 UTC)",
      ],
      [
        "CONSENT",
        "Participant",
        "Max",
        "Child:1",
        "b.pdf",
        "deleted",
        "",
        "2026-11-01 10:00 UTC",
      ],
      [
        "PHOTO",
        "Participant",
        "",
        "Child:2",
        "c.jpg",
        "exists",
        "",
        "unknown (not in the change log, which started 2026-08-14 10:00 UTC)",
      ],
    ]);
  });
});

describe("restoreMissingFiles", () => {
  const png = { content_type: "image/png", stub: true };
  const pdf = { content_type: "application/pdf", stub: true };

  /** current docs by id, the file stubs of earlier revisions by `<id>@<rev>` */
  function makeRestoreStub(
    current: Record<string, object>,
    previous: Record<string, Record<string, object>>,
    hasAuditLog: boolean,
  ) {
    const post = vi.fn(
      async (_: string, body: { docs: { id: string; rev?: string }[] }) => ({
        results: body.docs.map(({ id, rev }) => {
          const doc = rev
            ? previous[`${id}@${rev}`] && {
                _id: id,
                _rev: rev,
                _attachments: previous[`${id}@${rev}`],
              }
            : current[id];
          return { id, docs: [doc ? { ok: doc } : { error: {} }] };
        }),
      }),
    );
    const getAttachment = vi.fn(async (path: string) =>
      Buffer.from(`data of ${path}`),
    );
    let revs = 0;
    const putAttachment = vi.fn(async () => ({
      ok: true,
      rev: `${6 + revs}-new${revs++}`,
    }));
    const putAll = vi.fn(async (docs: { _id: string }[]) =>
      docs.map((doc) => ({ id: doc._id, ok: true })),
    );
    const databaseExists = vi.fn(async () => hasAuditLog);
    return {
      post,
      getAttachment,
      putAttachment,
      putAll,
      databaseExists,
    } as unknown as Couchdb & {
      getAttachment: typeof getAttachment;
      putAttachment: typeof putAttachment;
      putAll: typeof putAll;
    };
  }

  it("copies each recoverable file from its revision and never overwrites a file present again", async () => {
    const couchdb = makeRestoreStub(
      // consent was uploaded again since the scan
      {
        "Child:1": {
          _id: "Child:1",
          _rev: "5-cur",
          _attachments: { consent: pdf },
        },
      },
      { "Child:1@1-a": { photo: png }, "Child:1@2-b": { consent: pdf } },
      false,
    );
    const record: RecordWithMissingFiles = {
      entityId: "Child:1",
      attachmentsDoc: "exists",
      attachmentsRev: "5-cur",
      missingFiles: [
        { field: "photo", fileName: "a.png", recoverableFrom: "1-a" },
        { field: "consent", fileName: "b.pdf", recoverableFrom: "2-b" },
        { field: "other", fileName: "c.pdf" },
      ],
    };

    const result = await restoreMissingFiles(couchdb, [record]);

    expect(couchdb.getAttachment).toHaveBeenCalledExactlyOnceWith(
      "/app-attachments/Child%3A1/photo?rev=1-a",
    );
    expect(couchdb.putAttachment).toHaveBeenCalledExactlyOnceWith(
      "Child%3A1/photo?rev=5-cur",
      expect.any(Buffer),
      "image/png",
    );
    expect(result.restored).toEqual([
      { entityId: "Child:1", files: ["photo"] },
    ]);
    expect(couchdb.putAll).not.toHaveBeenCalled();
  });

  it("recreates a deleted attachments doc and records the restore of its deletion in the audit log", async () => {
    const couchdb = makeRestoreStub(
      {},
      { "Child:1@2-old": { photo: png } },
      true,
    );

    const result = await restoreMissingFiles(couchdb, [
      {
        entityId: "Child:1",
        attachmentsDoc: "deleted",
        attachmentsRev: "3-del",
        missingFiles: [
          { field: "photo", fileName: "a.png", recoverableFrom: "2-old" },
        ],
      },
    ]);

    expect(couchdb.putAttachment).toHaveBeenCalledWith(
      "Child%3A1/photo",
      expect.any(Buffer),
      "image/png",
    );
    expect(couchdb.putAll).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          entityId: "Child:1",
          database: "app-attachments",
          operation: "update",
          rev: "6-new0",
          restoreOf: ["3-del"],
          user: expect.objectContaining({ id: "ndb-cli" }),
        }),
      ],
      "app-attachments-audit",
    );
    expect(result.auditRecords).toBe(1);
  });

  it("reports a file whose revision was compacted since the scan as failed", async () => {
    const couchdb = makeRestoreStub(
      { "Child:1": { _id: "Child:1", _rev: "5-cur", _attachments: {} } },
      {},
      true,
    );

    const result = await restoreMissingFiles(couchdb, [
      {
        entityId: "Child:1",
        attachmentsDoc: "exists",
        attachmentsRev: "5-cur",
        missingFiles: [
          { field: "photo", fileName: "a.png", recoverableFrom: "1-a" },
        ],
      },
    ]);

    expect(couchdb.putAttachment).not.toHaveBeenCalled();
    expect(result.restored).toEqual([]);
    expect(result.failed).toEqual([
      {
        entityId: "Child:1",
        error: expect.stringContaining("photo (rev 1-a)"),
      },
    ]);
  });
});
