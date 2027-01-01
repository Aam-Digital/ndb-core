import { describe, expect, it, vi } from "vitest";
import type { Couchdb } from "./couchdb-client.js";
import {
  type AuditRecord,
  loadRecordHistory,
  uploadTime,
} from "./record-history.js";

describe("uploadTime", () => {
  const change = (other: Partial<AuditRecord>): AuditRecord => ({
    entityId: "Child:1",
    operation: "update",
    timestamp: "2026-11-20",
    ...other,
  });

  it.each<[string, Partial<AuditRecord>[], string | undefined]>([
    ["created with the file", [{ diff: [{ photo: "me.jpg" }] }], "2026-11-20"],
    ["file added", [{ diff: { photo: ["me.jpg"] } }], "2026-11-20"],
    [
      "file replaced",
      [{ diff: { photo: ["old.jpg", "me.jpg"] } }],
      "2026-11-20",
    ],
    [
      "same file set again after clearing it",
      [
        { diff: { photo: ["me.jpg"] }, timestamp: "2026-11-01" },
        { diff: { photo: ["me.jpg", 0, 0] }, timestamp: "2026-11-10" },
        { diff: { photo: ["me.jpg"] } },
      ],
      "2026-11-20",
    ],
    [
      "only other fields changed",
      [
        { diff: { photo: ["me.jpg"] }, operation: "baseline" },
        { diff: { name: ["Max"] } },
      ],
      undefined,
    ],
  ])(
    "is the latest change that set the field to the file's name (%s)",
    (_, changes, expected) => {
      expect(uploadTime(changes.map(change), "photo", "me.jpg")).toBe(expected);
    },
  );
});

describe("loadRecordHistory", () => {
  it("groups the changes by record and tells when the change log started", async () => {
    const changes = [
      { entityId: "Child:1", operation: "update", timestamp: "2026-11-20" },
      { entityId: "Child:1", operation: "create", timestamp: "2026-11-01" },
      { entityId: "Child:2", operation: "update", timestamp: "2026-11-05" },
    ];
    const couchdb = {
      databaseExists: vi.fn(async () => true),
      post: vi.fn(async (_: string, body: { queries: object[] }) => ({
        results: body.queries.map(({ startkey }: any) => ({
          rows: changes
            .filter((c) => startkey === `AuditRecord:${c.entityId}:`)
            .map((doc) => ({ doc })),
        })),
      })),
      get: vi.fn(async () => ({
        results: [{ doc: changes[2] }, { doc: changes[1] }],
      })),
    } as unknown as Couchdb;

    const history = await loadRecordHistory(couchdb, ["Child:1", "Child:1"]);

    expect(history?.startedAt).toBe("2026-11-01");
    expect([...history!.changes.keys()]).toEqual(["Child:1"]);
    expect(history!.changes.get("Child:1")).toHaveLength(2);
  });

  it("is undefined for a system without change log", async () => {
    const couchdb = {
      databaseExists: vi.fn(async () => false),
    } as unknown as Couchdb;

    expect(await loadRecordHistory(couchdb, ["Child:1"])).toBeUndefined();
  });
});
