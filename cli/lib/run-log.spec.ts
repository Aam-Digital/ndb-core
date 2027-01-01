import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  noteInRunLog,
  recordChange,
  runLogName,
  startRunLog,
  stopRunLog,
} from "./run-log.js";

const start = new Date("2026-12-18T13:21:05.123Z");

describe("runLogName", () => {
  it.each([
    [{}, "2026-12-18T13-21-05Z_couchdb-missing-files"],
    [{ org: "myorg" }, "2026-12-18T13-21-05Z_couchdb-missing-files_org-myorg"],
    [
      { org: "a, b,c.example.com" },
      "2026-12-18T13-21-05Z_couchdb-missing-files_org-a+2",
    ],
    [
      { category: "prod", excludeCategory: "test" },
      "2026-12-18T13-21-05Z_couchdb-missing-files_category-prod_not-test",
    ],
    [
      { org: "x/../y" },
      "2026-12-18T13-21-05Z_couchdb-missing-files_org-x-..-y",
    ],
  ])("names the files of a run with filter %j safely", (filter, expected) => {
    expect(runLogName(start, ["couchdb", "missing-files"], filter)).toBe(
      expected,
    );
  });
});

describe("startRunLog", () => {
  afterEach(() => {
    stopRunLog();
    vi.restoreAllMocks();
  });

  function silenceTerminal() {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    return vi.spyOn(process.stderr, "write").mockReturnValue(true);
  }

  it("logs who ran what, the terminal output and notes, and journals writes only once there are some", () => {
    const dir = mkdtempSync(join(tmpdir(), "cli-run-log-"));
    const stderr = silenceTerminal();

    const files = startRunLog(dir, start, ["check"], {}, ["check"]);
    process.stdout.write("✓ myorg\n");
    noteInRunLog("answer: y");
    expect(existsSync(files.changes)).toBe(false);
    recordChange({
      time: start.toISOString(),
      org: "myorg.example.com",
      operation: "put",
      db: "app",
      docId: "Child:1",
      ok: true,
    });
    stopRunLog();

    const log = readFileSync(files.log, "utf8");
    expect(log).toMatch(/^# ndb-core cli check\n# started 2026-12-18T13:21:05/);
    expect(log).toContain("✓ myorg\n# answer: y\n");
    expect(log).toMatch(/# finished .*, 1 write\(s\) to CouchDB\n$/);
    expect(
      readFileSync(files.changes, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line).docId),
    ).toEqual(["Child:1"]);
    expect(stderr).toHaveBeenCalledWith(
      expect.stringContaining(`Changes: ${files.changes}`),
    );
  });

  it("deletes run logs older than the retention period, nothing else", () => {
    const dir = mkdtempSync(join(tmpdir(), "cli-run-log-"));
    const old = start.getTime() / 1000 - 91 * 24 * 60 * 60;
    for (const name of ["old.log", "old.changes.jsonl", "old-notes.txt"]) {
      writeFileSync(join(dir, name), "");
      utimesSync(join(dir, name), old, old);
    }
    writeFileSync(join(dir, "recent.log"), "");
    silenceTerminal();

    startRunLog(dir, start, ["check"], {}, ["check"]);

    expect(readdirSync(dir).sort()).toEqual([
      "2026-12-18T13-21-05Z_check.log",
      "old-notes.txt",
      "recent.log",
    ]);
  });
});
