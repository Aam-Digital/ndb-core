import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Couchdb } from "../lib/couchdb-client.js";
import { registerCouchdbCommand } from "./couchdb.js";

vi.mock("../lib/load-credentials.js", () => ({
  loadCredentials: async () => ({
    orgs: [{ url: "a.example.com", password: "pw", category: "" }],
  }),
}));

describe("couchdb cleanup-attachments", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process, "exit").mockImplementation((() => {}) as never);
    vi.spyOn(Couchdb.prototype, "get").mockImplementation((async (
      path: string,
    ) =>
      path.startsWith("/app-attachments")
        ? [{ id: "Child:1", value: { rev: "1-a" } }]
        : []) as Couchdb["get"]);
  });

  afterEach(() => vi.restoreAllMocks());

  const deletedRow = { ok: true, id: "Child:1", rev: "2-b" };
  const refusedRow = { id: "Child:1", error: "conflict", reason: "conflict" };

  it.each([
    ["exits with an error if a doc was refused", async () => [refusedRow], [1]],
    [
      "exits with an error if the request for an org failed as a whole",
      () => Promise.reject(new Error("HTTP 500")),
      [1],
    ],
    ["exits normally if everything was deleted", async () => [deletedRow], []],
  ])("%s", async (_, bulkDocsResponse, exitCodes) => {
    vi.spyOn(Couchdb.prototype, "putAll").mockImplementation(bulkDocsResponse);
    const program = new Command();
    registerCouchdbCommand(program);

    await program.parseAsync(["couchdb", "cleanup-attachments", "--yes"], {
      from: "user",
    });

    expect(vi.mocked(process.exit).mock.calls.flat()).toEqual(exitCodes);
  });
});
