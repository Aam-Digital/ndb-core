import { describe, expect, it, vi } from "vitest";
import type { Couchdb } from "../lib/couchdb-client.js";
import {
  countLostAttachments,
  findLostAttachments,
  formatLostAttachments,
  type LostAttachments,
  restoreLostAttachments,
  unrecoverableDetailsRows,
} from "./lost-attachments.js";

/** a `Child` has the file fields `photo` and `consent`; `Other` has none */
const entityConfig = {
  data: {
    "entity:Child": {
      attributes: {
        name: { dataType: "string" },
        photo: { dataType: "photo" },
        consent: { dataType: "file" },
      },
    },
  },
};

interface StubState {
  /** current doc fields per entity in `app`; `_deleted` marks a deleted entity */
  entities?: Record<string, Record<string, unknown>>;
  /** current state per doc in `app-attachments`, with its file names */
  attachmentDocs?: Record<
    string,
    { rev: string; deleted?: boolean; files?: string[] }
  >;
  /** `_revisions` per `<id>@<rev>` of `app-attachments` */
  revisions?: Record<string, { start: number; ids: string[] }>;
  /** revs of `app-attachments` still available (not compacted), with their files */
  availableRevs?: Record<string, string[]>;
  /** records in `app-attachments-audit`; undefined if the db does not exist */
  auditRecords?: object[];
  /** records in `app-audit`; undefined if the db does not exist */
  entityAuditRecords?: { entityId: string; [key: string]: unknown }[];
}

const stubs = (files: string[] = []) =>
  Object.fromEntries(files.map((f) => [f, { stub: true }]));

/** in-memory stand-in for the CouchDB endpoints the scan uses */
function makeStubCouchdb(state: StubState) {
  const entities = state.entities ?? {};
  const attachmentDocs = state.attachmentDocs ?? {};

  const get = vi.fn(async (path: string) => {
    if (path === "/app/Config:CONFIG_ENTITY") return entityConfig;
    if (path.startsWith("/app-audit/_changes")) {
      return { results: state.entityAuditRecords!.map((doc) => ({ doc })) };
    }
    expect(path).toBe("/app-attachments/_changes");
    return {
      results: Object.entries(attachmentDocs).map(([id, doc]) => ({
        id,
        changes: [{ rev: doc.rev }],
        ...(doc.deleted ? { deleted: true } : {}),
      })),
    };
  });

  const bulkGet = (path: string, { id, rev }: { id: string; rev?: string }) => {
    if (!rev) {
      const current = attachmentDocs[id];
      if (!current) return undefined;
      return current.deleted
        ? { _id: id, _rev: current.rev, _deleted: true }
        : { _id: id, _rev: current.rev, _attachments: stubs(current.files) };
    }
    const key = `${id}@${rev}`;
    if (path.includes("revs=true")) {
      return { _id: id, _rev: rev, _revisions: state.revisions?.[key] };
    }
    const files = state.availableRevs?.[key];
    return files && { _id: id, _rev: rev, _attachments: stubs(files) };
  };

  const post = vi.fn(async (path: string, body: any) => {
    if (path.startsWith("/app-attachments-audit/_changes")) {
      return { results: state.auditRecords!.map((doc) => ({ doc })) };
    }
    if (path === "/app-audit/_all_docs/queries") {
      return {
        results: body.queries.map(({ startkey }: { startkey: string }) => ({
          rows: state
            .entityAuditRecords!.filter(
              (doc) => startkey === `AuditRecord:${doc.entityId}:`,
            )
            .map((doc) => ({ doc })),
        })),
      };
    }
    if (path.includes("/_bulk_get")) {
      return {
        results: body.docs.map((ref: { id: string; rev?: string }) => {
          const doc = bulkGet(path, ref);
          return { id: ref.id, docs: [doc ? { ok: doc } : { error: {} }] };
        }),
      };
    }
    expect(path).toBe("/app/_all_docs");
    expect(body).toMatchObject({ include_docs: true, conflicts: true });
    return {
      rows: body.keys.map((key: string) =>
        entities[key]
          ? {
              key,
              value: {},
              doc: entities[key]._deleted
                ? null
                : { _id: key, ...entities[key] },
            }
          : { key, error: "not_found" },
      ),
    };
  });

  return {
    get,
    post,
    databaseExists: vi.fn(async (db: string) =>
      db === "app-audit"
        ? state.entityAuditRecords !== undefined
        : state.auditRecords !== undefined,
    ),
  } as unknown as Couchdb & { get: typeof get; post: typeof post };
}

describe("findLostAttachments", () => {
  it("reports attachments deleted while the entity still exists, with the files still recoverable", async () => {
    const couchdb = makeStubCouchdb({
      entities: { "Child:1": { photo: "me.jpg" } },
      attachmentDocs: { "Child:1": { rev: "3-del", deleted: true } },
      revisions: { "Child:1@3-del": { start: 3, ids: ["del", "two", "one"] } },
      availableRevs: { "Child:1@2-two": ["photo"] },
    });

    const result = await findLostAttachments(couchdb);

    expect(result).toEqual([
      {
        entityId: "Child:1",
        deletedRev: "3-del",
        attachmentsDocExists: false,
        resolved: false,
        missingFields: [{ field: "photo", fileName: "me.jpg" }],
        recoverable: true,
        previousRev: "2-two",
        files: ["photo"],
        missingFiles: ["photo"],
        // no audit log on this system
        restoreDocumented: undefined,
      },
    ]);
  });

  it("ignores attachments deleted together with their entity", async () => {
    const couchdb = makeStubCouchdb({
      entities: { "Child:1": { _deleted: true } },
      attachmentDocs: {
        "Child:1": { rev: "3-del", deleted: true },
        "Child:2": { rev: "3-del", deleted: true },
        "Child:3": { rev: "1-live" },
      },
    });

    expect(await findLostAttachments(couchdb)).toEqual([]);
  });

  it.each<[string, Record<string, unknown>, object, Partial<LostAttachments>]>([
    [
      "files deleted",
      { photo: "me.jpg" },
      { deleted: true },
      {
        resolved: false,
        missingFields: [{ field: "photo", fileName: "me.jpg" }],
        missingFiles: ["photo"],
      },
    ],
    [
      "one of two files back",
      { photo: "me.jpg", consent: "signed.pdf" },
      { files: ["photo"] },
      {
        resolved: false,
        missingFields: [{ field: "consent", fileName: "signed.pdf" }],
        missingFiles: ["consent"],
      },
    ],
    [
      "all files re-uploaded or restored",
      { photo: "new.jpg", consent: "signed.pdf" },
      { files: ["photo", "consent"] },
      { resolved: true, missingFields: [] },
    ],
    [
      "a field cleared since",
      { photo: "me.jpg", consent: "" },
      { files: ["photo"] },
      { resolved: true, missingFields: [] },
    ],
    [
      "a value in a field not of a file type",
      { photo: "me.jpg", name: "Max" },
      { files: ["photo"] },
      { resolved: true, missingFields: [] },
    ],
  ])(
    "judges a record resolved once all files its file fields reference are present (%s)",
    async (_, entity, current, expected) => {
      const couchdb = makeStubCouchdb({
        entities: { "Child:1": entity },
        attachmentDocs: { "Child:1": { rev: "4-cur", ...current } },
        auditRecords: [
          {
            entityId: "Child:1",
            operation: "delete",
            rev: "3-del",
            parentRev: "2-old",
          },
        ],
        // the old revision also holds a file not referenced anymore
        availableRevs: { "Child:1@2-old": ["photo", "consent", "name"] },
      });

      const [record] = await findLostAttachments(couchdb);

      expect(record).toMatchObject(expected);
      // recoverability is only looked up for records not resolved
      expect(record.recoverable).toBe(expected.resolved ? undefined : true);
    },
  );

  it.each([
    ["deleted doc", { deleted: true }, false, ["a", "b"]],
    [
      "doc with some files uploaded again",
      { files: ["a", "new"] },
      false,
      ["b"],
    ],
    ["doc with all files back", { files: ["a", "b"] }, true, []],
  ])(
    "judges records of types without file fields by the files of the revision before the deletion (%s)",
    async (_, current, resolved, missingFiles) => {
      const couchdb = makeStubCouchdb({
        entities: { "Other:1": {} },
        attachmentDocs: { "Other:1": { rev: "4-cur", ...current } },
        auditRecords: [
          {
            entityId: "Other:1",
            operation: "delete",
            rev: "3-del",
            parentRev: "2-old",
          },
        ],
        availableRevs: { "Other:1@2-old": ["a", "b"] },
      });

      const [record] = await findLostAttachments(couchdb);

      expect(record).toMatchObject({ resolved, missingFiles });
      expect(record.missingFields).toBeUndefined();
    },
  );

  it("adds who and when from the audit db and recognizes restores recorded there", async () => {
    const couchdb = makeStubCouchdb({
      entities: { "Other:1": {}, "Other:2": {} },
      attachmentDocs: {
        "Other:1": { rev: "3-del", deleted: true },
        "Other:2": { rev: "4-new", files: ["a"] },
      },
      auditRecords: [
        {
          entityId: "Other:2",
          operation: "delete",
          rev: "3-del2",
          parentRev: "2-old2",
          timestamp: "2026-11-25T13:37:00.000Z",
          user: { id: "u1", name: "user1" },
        },
        {
          entityId: "Other:1",
          operation: "delete",
          rev: "3-del",
          parentRev: "2-old1",
          timestamp: "2026-11-25T13:36:00.000Z",
          user: { id: "u1", name: "user1" },
        },
        { entityId: "Other:2", operation: "update", restoreOf: ["3-del2"] },
      ],
      // 2-old1 is compacted already
      availableRevs: { "Other:2@2-old2": ["a"] },
    });

    const result = await findLostAttachments(couchdb);

    expect(result).toEqual([
      {
        entityId: "Other:1",
        deletedRev: "3-del",
        deletedAt: "2026-11-25T13:36:00.000Z",
        deletedBy: "user1",
        attachmentsDocExists: false,
        resolved: false,
        recoverable: false,
        previousRev: "2-old1",
        restoreDocumented: false,
      },
      {
        entityId: "Other:2",
        deletedRev: "3-del2",
        deletedAt: "2026-11-25T13:37:00.000Z",
        deletedBy: "user1",
        attachmentsDocExists: true,
        resolved: true,
        recoverable: true,
        previousRev: "2-old2",
        files: ["a"],
        missingFiles: [],
        restoreDocumented: true,
      },
    ]);
  });

  // the cases of the change log are covered by record-history.spec.ts
  it("dates each unrecoverable file by the change in app-audit that set its field to its name", async () => {
    const couchdb = makeStubCouchdb({
      entities: { "Child:1": { photo: "me.jpg", consent: "c.pdf" } },
      attachmentDocs: { "Child:1": { rev: "3-del", deleted: true } },
      auditRecords: [],
      entityAuditRecords: [
        {
          entityId: "Child:1",
          operation: "update",
          diff: { photo: ["me.jpg"] },
          timestamp: "2026-11-20",
        },
        // another record's change
        {
          entityId: "Child:2",
          operation: "update",
          diff: { photo: ["me.jpg"] },
          timestamp: "2026-11-24",
        },
      ],
    });

    const [record] = await findLostAttachments(couchdb);

    expect(record.recoverable).toBe(false);
    expect(record.missingFields).toEqual([
      { field: "photo", fileName: "me.jpg", uploadedAt: "2026-11-20" },
      { field: "consent", fileName: "c.pdf", uploadedAt: undefined },
    ]);
  });

  it("checks the data of unrecoverable records: its changes in app-audit since the attachment deletion, its conflicts and when app-audit started", async () => {
    const couchdb = makeStubCouchdb({
      entities: { "Child:1": { photo: "me.jpg", _conflicts: ["2-other"] } },
      attachmentDocs: { "Child:1": { rev: "3-del", deleted: true } },
      auditRecords: [
        {
          entityId: "Child:1",
          operation: "delete",
          rev: "3-del",
          timestamp: "2026-11-25T13:36:00.000Z",
        },
      ],
      entityAuditRecords: [
        ["2026-11-26T00:00:00.000Z", "baseline"],
        ["2026-11-01T00:00:00.000Z", "update"],
        ["2026-11-26T00:00:00.000Z", "update"],
        ["2026-11-25T13:36:00.000Z", "update"],
      ].map(([timestamp, operation]) => ({
        entityId: "Child:1",
        operation,
        timestamp,
        user: { id: "u1", name: "user1" },
      })),
    });

    const [record] = await findLostAttachments(couchdb);

    expect(record.changeLogStartedAt).toBe("2026-11-01T00:00:00.000Z");
    expect(record.recordConflicts).toEqual(["2-other"]);
    expect(record.recordChangesSinceAttachmentDeletion).toEqual([
      { at: "2026-11-25T13:36:00.000Z", by: "user1" },
      { at: "2026-11-26T00:00:00.000Z", by: "user1" },
    ]);
  });

  it("needs the same number of requests however many records are affected", async () => {
    const ids = Array.from({ length: 300 }, (_, i) => `Child:${i}`);
    const couchdb = makeStubCouchdb({
      entities: Object.fromEntries(ids.map((id) => [id, { photo: "a.jpg" }])),
      attachmentDocs: Object.fromEntries(
        ids.map((id) => [id, { rev: "2-del", deleted: true }]),
      ),
      revisions: Object.fromEntries(
        ids.map((id) => [`${id}@2-del`, { start: 2, ids: ["del", "one"] }]),
      ),
    });

    const result = await findLostAttachments(couchdb);

    expect(result).toHaveLength(300);
    // _changes + _all_docs of app + config + 3x _bulk_get (current, history, previous)
    expect(couchdb.get.mock.calls.length + couchdb.post.mock.calls.length).toBe(
      6,
    );
  });
});

describe("formatLostAttachments", () => {
  const record = (
    entityId: string,
    other: Partial<LostAttachments>,
  ): LostAttachments => ({
    entityId,
    deletedRev: "3-x",
    deletedAt: "2026-11-25T13:36:00.000Z",
    deletedBy: "user1",
    attachmentsDocExists: false,
    resolved: false,
    recoverable: true,
    previousRev: "2-x",
    files: ["photo"],
    ...other,
  });

  it("lists only records with files still missing; resolved ones are only counted", () => {
    const photo = { field: "photo", fileName: "me.jpg" };
    const lost = [
      record("Child:1", { missingFields: [photo], missingFiles: ["photo"] }),
      // re-uploaded or restored from a backup
      record("Child:2", { resolved: true, missingFields: [] }),
      record("Child:3", {
        recoverable: false,
        missingFields: [
          { ...photo, uploadedAt: "2026-11-20T09:00:00.000Z" },
          { field: "consent", fileName: "c.pdf" },
        ],
        changeLogStartedAt: "2026-08-14T10:00:00.000Z",
      }),
      // the revision before the deletion lacks the file the record references
      record("Child:4", {
        missingFields: [{ field: "consent", fileName: "c.pdf" }],
        missingFiles: [],
      }),
      // a type without known file fields
      record("Other:5", {
        deletedAt: undefined,
        deletedBy: undefined,
        missingFiles: ["photo"],
      }),
    ];

    expect(formatLostAttachments(lost)).toEqual([
      "2026-11-25  user1: 3 record(s) (3 Child)",
      "unknown date  unknown user: 1 record(s) (1 Other)",
      "files missing, still recoverable:",
      '  Child:1  rev 2-x  files: photo "me.jpg"',
      "  Other:5  rev 2-x  files: photo",
      "change log (app-audit) since 2026-08-14",
      "not recoverable, deleted 2026-11-25 (from 2026-11-25 13:36 UTC): 2 record(s)",
      "  1 file(s) uploaded at known times: a backup from between 2026-11-20 09:00 UTC and 2026-11-25 13:36 UTC holds them",
      "  2 file(s) with unknown upload time (not in the audit log): the last backup before the deletion should hold them",
    ]);
    expect(countLostAttachments(lost)).toEqual({
      lost: 5,
      resolved: 1,
      missingRecoverable: 2,
      notRecoverable: 2,
    });
  });
});

describe("formatLostAttachments for records not recoverable", () => {
  const unrecoverable = (
    deletedAt: string,
    ...uploadedAt: (string | undefined)[]
  ): LostAttachments => ({
    entityId: "Child:1",
    deletedRev: "3-x",
    deletedAt,
    attachmentsDocExists: false,
    resolved: false,
    recoverable: false,
    missingFields: uploadedAt.map((at) => ({
      field: "photo",
      fileName: "me.jpg",
      uploadedAt: at,
    })),
  });

  it("shows per deletion day from when a backup holds the files", () => {
    const lines = formatLostAttachments([
      unrecoverable(
        "2026-11-25T13:36:00.000Z",
        "2026-11-02T08:00:00.000Z",
        undefined,
      ),
      unrecoverable("2026-11-25T15:00:00.000Z", "2026-11-20T09:30:00.000Z"),
      unrecoverable("2026-11-25T15:01:00.000Z", undefined),
      unrecoverable("2026-11-26T10:00:00.000Z", "2026-11-26T11:00:00.000Z"),
    ]).filter((line) => !line.includes("unknown user"));

    expect(lines).toEqual([
      "not recoverable, deleted 2026-11-25 (from 2026-11-25 13:36 UTC): 3 record(s)",
      "  2 file(s) uploaded at known times: a backup from between 2026-11-20 09:30 UTC and 2026-11-25 13:36 UTC holds them",
      "  2 file(s) with unknown upload time (not in the audit log): the last backup before the deletion should hold them",
      "not recoverable, deleted 2026-11-26 (from 2026-11-26 10:00 UTC): 1 record(s)",
      "  1 file(s) uploaded at known times, the last at 2026-11-26 11:00 UTC, after the first deletion: no single backup holds all of them (see --details-file for each file's upload time)",
    ]);
  });
});

describe("unrecoverableDetailsRows", () => {
  it("has a row per missing file: the label of its field, the record's type and text, the file's name, when it was uploaded, the state of the record's data and its link", () => {
    const rows = unrecoverableDetailsRows(
      [
        {
          entityId: "Child:1",
          deletedRev: "3-x",
          deletedAt: "2026-11-25T13:36:00.000Z",
          deletedBy: "user1",
          attachmentsDocExists: false,
          resolved: false,
          missingFields: [
            {
              field: "photo",
              fileName: "me.jpg",
              uploadedAt: "2026-11-20T09:30:00.000Z",
            },
            { field: "consent", fileName: "signed.pdf" },
          ],
          recoverable: false,
          recordText: "Max Muster",
          recordChangesSinceAttachmentDeletion: [],
          changeLogStartedAt: "2026-08-14T10:00:00.000Z",
        },
        {
          entityId: "Note:2",
          deletedRev: "3-y",
          attachmentsDocExists: false,
          resolved: false,
          recoverable: false,
        },
      ],
      {
        label: (type) => (type === "Child" ? "Participant" : type),
        fieldLabel: (_, field) =>
          field === "consent" ? "Consent form" : field,
        link: (id) => (id === "Child:1" ? "https://x/c/child/1" : undefined),
      },
    );

    expect(rows).toEqual([
      [
        "photo",
        "Participant",
        "Max Muster",
        "Child:1",
        "me.jpg",
        "uploaded 2026-11-20 09:30 UTC",
        "files deleted 2026-11-25 13:36 UTC by user1",
        "present, unchanged since the attachment deletion, no conflicts",
        "https://x/c/child/1",
      ],
      [
        "Consent form",
        "Participant",
        "Max Muster",
        "Child:1",
        "signed.pdf",
        "uploaded at an unknown time (not in the change log, which started 2026-08-14)",
        "files deleted 2026-11-25 13:36 UTC by user1",
        "present, unchanged since the attachment deletion, no conflicts",
        "https://x/c/child/1",
      ],
      [
        "unknown field",
        "Note",
        "?",
        "Note:2",
        "?",
        "uploaded at an unknown time",
        "files deleted at an unknown time by an unknown user",
        "present, changes not checked (attachment deletion time unknown), no conflicts",
        "",
      ],
    ]);
  });

  it.each<[string, Partial<LostAttachments>, string]>([
    [
      "changed since",
      {
        recordChangesSinceAttachmentDeletion: [
          { at: "2026-11-26T08:00:00.000Z", by: "user2" },
          { at: "2026-11-27T09:00:00.000Z" },
        ],
      },
      "present, changed 2 time(s) since the attachment deletion, last 2026-11-27 09:00 UTC by an unknown user, no conflicts",
    ],
    [
      "no change log, with conflicts",
      { recordConflicts: ["2-a", "2-b"] },
      "present, changes not checked (no change log), 2 conflicting version(s)",
    ],
    [
      "change log started after the attachment deletion",
      {
        recordChangesSinceAttachmentDeletion: [],
        changeLogStartedAt: "2026-12-01T00:00:00.000Z",
      },
      "present, unchanged since the change log started 2026-12-01 (after the attachment deletion), no conflicts",
    ],
  ])(
    "states what was checked of the record's data (%s)",
    (_, other, expected) => {
      const [row] = unrecoverableDetailsRows([
        {
          entityId: "Child:1",
          deletedRev: "3-x",
          deletedAt: "2026-11-25T13:36:00.000Z",
          attachmentsDocExists: false,
          resolved: false,
          recoverable: false,
          ...other,
        },
      ]);

      expect(row[7]).toBe(expected);
    },
  );
});

describe("restoreLostAttachments", () => {
  const png = { content_type: "image/png", stub: true };
  const pdf = { content_type: "application/pdf", stub: true };

  /** current docs by id and the file stubs of old revisions by `<id>@<rev>` */
  function makeRestoreStub(
    current: Record<string, object>,
    previous: Record<string, Record<string, object>> = {},
  ) {
    const putAll = vi.fn(async (docs: { _id: string }[]) =>
      docs.map((doc) => ({ id: doc._id, ok: true, rev: "9-audit" })),
    );
    const post = vi.fn(
      async (path: string, body: { docs: { id: string; rev?: string }[] }) => ({
        results: body.docs.map(({ id, rev }) => {
          const doc = rev
            ? previous[`${id}@${rev}`] && {
                _id: id,
                _rev: rev,
                _attachments: previous[`${id}@${rev}`],
              }
            : current[id];
          // file data is never inlined into a (possibly huge) bulk request
          expect(path).not.toContain("attachments=true");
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
    return {
      post,
      putAll,
      getAttachment,
      putAttachment,
    } as unknown as Couchdb & {
      putAll: typeof putAll;
      getAttachment: typeof getAttachment;
      putAttachment: typeof putAttachment;
    };
  }

  const lost = (
    entityId: string,
    other: Partial<LostAttachments> = {},
  ): LostAttachments => ({
    entityId,
    deletedRev: "3-del",
    attachmentsDocExists: false,
    resolved: false,
    recoverable: true,
    previousRev: "2-old",
    files: ["photo"],
    missingFiles: ["photo"],
    restoreDocumented: false,
    ...other,
  });

  it("copies each file of the previous revision into the deleted doc, one request per file, and records it", async () => {
    const couchdb = makeRestoreStub(
      { "Child:1": { _id: "Child:1", _rev: "3-del", _deleted: true } },
      { "Child:1@2-old": { photo: png, "doc.pdf": pdf } },
    );

    const result = await restoreLostAttachments(couchdb, [
      lost("Child:1", { missingFiles: ["photo", "doc.pdf"] }),
    ]);

    expect(couchdb.getAttachment).toHaveBeenCalledWith(
      "/app-attachments/Child%3A1/photo?rev=2-old",
    );
    expect(couchdb.putAttachment.mock.calls).toEqual([
      // recreated on top of the tombstone without rev, then chained
      ["Child%3A1/photo", expect.any(Buffer), "image/png"],
      ["Child%3A1/doc.pdf?rev=6-new0", expect.any(Buffer), "application/pdf"],
    ]);
    expect(couchdb.putAll).toHaveBeenCalledExactlyOnceWith(
      [
        expect.objectContaining({
          _id: expect.stringMatching(/^AuditRecord:Child:1:.+Z:7-new1$/),
          entityId: "Child:1",
          database: "app-attachments",
          operation: "update",
          rev: "7-new1",
          parentRev: "3-del",
          user: { id: "ndb-cli", name: "ndb-cli", roles: [] },
          restoreOf: ["3-del"],
          comment: expect.stringContaining(
            "Restored 2 file(s) (photo, doc.pdf)",
          ),
        }),
      ],
      "app-attachments-audit",
    );
    expect(result).toEqual({
      restored: ["Child:1"],
      unchanged: [],
      failed: [],
      auditRecords: 1,
    });
  });

  it("only adds the missing files the record references, keeping newer uploads", async () => {
    const couchdb = makeRestoreStub(
      {
        "Child:1": {
          _id: "Child:1",
          _rev: "5-cur",
          _attachments: { photo: { stub: true } },
        },
      },
      // `old` is no longer referenced by the record
      { "Child:1@2-old": { photo: png, doc: pdf, old: pdf } },
    );

    await restoreLostAttachments(couchdb, [
      lost("Child:1", {
        files: ["photo", "doc", "old"],
        missingFiles: ["doc"],
      }),
    ]);

    expect(couchdb.putAttachment).toHaveBeenCalledExactlyOnceWith(
      "Child%3A1/doc?rev=5-cur",
      expect.any(Buffer),
      "application/pdf",
    );
  });

  it("goes on with the other records when one fails, reporting the cause", async () => {
    const couchdb = makeRestoreStub(
      {},
      { "Child:1@2-old": { photo: png }, "Child:2@2-old": { photo: png } },
    );
    couchdb.getAttachment.mockRejectedValueOnce(
      new Error("fetch failed", { cause: { code: "ECONNRESET" } }),
    );

    const result = await restoreLostAttachments(couchdb, [
      lost("Child:1"),
      lost("Child:2"),
    ]);

    expect(result).toEqual({
      restored: ["Child:2"],
      unchanged: [],
      failed: [{ entityId: "Child:1", error: "fetch failed (ECONNRESET)" }],
      auditRecords: 1,
    });
  });

  it("records a restore found already done without touching the files", async () => {
    const couchdb = makeRestoreStub({
      "Child:2": {
        _id: "Child:2",
        _rev: "4-cur",
        _attachments: stubs(["photo"]),
      },
    });

    const result = await restoreLostAttachments(couchdb, [
      lost("Child:2", { missingFiles: [] }),
    ]);

    expect(couchdb.putAll).toHaveBeenCalledExactlyOnceWith(
      [
        expect.objectContaining({
          rev: "4-cur",
          restoreOf: ["3-del"],
          comment: expect.stringContaining("already present again"),
        }),
      ],
      "app-attachments-audit",
    );
    expect(result).toMatchObject({ unchanged: ["Child:2"], auditRecords: 1 });
  });

  it.each<[string, Partial<LostAttachments>]>([
    ["the restore is recorded already", { restoreDocumented: true }],
    ["the system has no audit log", { restoreDocumented: undefined }],
    ["the record is resolved", { resolved: true, missingFiles: ["photo"] }],
  ])("writes nothing when all files are back and %s", async (_, other) => {
    const couchdb = makeRestoreStub(
      {
        "Child:2": {
          _id: "Child:2",
          _rev: "4-cur",
          _attachments: stubs(["photo"]),
        },
      },
      { "Child:2@2-old": { photo: png } },
    );

    await restoreLostAttachments(couchdb, [
      lost("Child:2", { missingFiles: [], ...other }),
    ]);

    expect(couchdb.putAttachment).not.toHaveBeenCalled();
    expect(couchdb.putAll).not.toHaveBeenCalled();
  });
});
