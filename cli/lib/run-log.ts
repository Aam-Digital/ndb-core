import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { copyOutputToFile } from "./log-file.js";

/** run logs and change journals older than this are deleted when the CLI starts */
export const LOG_RETENTION_DAYS = 90;

/** a write to CouchDB, one line of the change journal */
export interface ChangeEntry {
  time: string;
  /** the org's host */
  org: string;
  operation: "put" | "bulk-docs" | "attachment" | "create-database";
  db: string;
  docId?: string;
  /** for an attachment: its name */
  attachment?: string;
  /** the rev the write replaced, if it was given (`_rev` or `?rev=`) */
  revBefore?: string;
  /** the rev the write produced */
  revAfter?: string;
  ok: boolean;
  error?: string;
  /** the doc before the write, where the command had it (e.g. migrations, `couchdb edit`) */
  before?: unknown;
  /** the doc as written; for an attachment its content type and size */
  after?: unknown;
  /** further details a command adds, e.g. the revision a restored file was copied from */
  details?: Record<string, unknown>;
}

/** what a command can add to the {@link ChangeEntry} of a write */
export type ChangeDetails = Pick<ChangeEntry, "before" | "details">;

export interface RunLogFiles {
  /** everything shown in the terminal, after a header saying who ran what */
  log: string;
  /** one {@link ChangeEntry} per line (JSON Lines), created with the first write */
  changes: string;
}

let active: (RunLogFiles & { writes: number; stop: () => void }) | undefined;

/**
 * The base name of a run's files: start time (UTC), command and org filter, e.g.
 * `2026-12-18T13-21-05Z_couchdb-missing-files_org-myorg+2`.
 */
export function runLogName(
  start: Date,
  command: string[],
  filter: { org?: string; category?: string; excludeCategory?: string } = {},
): string {
  const parts = [
    start.toISOString().slice(0, 19).replaceAll(":", "-") + "Z",
    command.join("-"),
  ];
  const orgs = filter.org
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (orgs?.length) {
    parts.push(`org-${orgs[0]}${orgs.length > 1 ? `+${orgs.length - 1}` : ""}`);
  }
  if (filter.category) parts.push(`category-${filter.category}`);
  if (filter.excludeCategory) parts.push(`not-${filter.excludeCategory}`);
  return parts
    .join("_")
    .replace(/[^A-Za-z0-9._+-]/g, "-")
    .slice(0, 150);
}

/**
 * Start logging this run into `dir`: everything shown in the terminal goes into the run log (without
 * colors), each write to CouchDB into the change journal (see {@link recordChange}). Logs older than
 * {@link LOG_RETENTION_DAYS} are deleted.
 *
 * @param argv the command line arguments, for the header
 */
export function startRunLog(
  dir: string,
  start: Date,
  command: string[],
  filter: { org?: string; category?: string; excludeCategory?: string },
  argv: string[],
): RunLogFiles {
  mkdirSync(dir, { recursive: true });
  deleteOldLogs(dir, start);
  const base = join(dir, runLogName(start, command, filter));
  const files = { log: `${base}.log`, changes: `${base}.changes.jsonl` };
  writeFileSync(
    files.log,
    [
      `# ndb-core cli ${argv.join(" ")}`,
      `# started ${start.toISOString()} by ${whoRan()}, cli version ${cliVersion()}`,
      "",
    ].join("\n"),
  );
  active = { ...files, writes: 0, stop: copyOutputToFile(files.log) };
  return files;
}

/**
 * Stop logging: a footer in the run log and, on the terminal, where the files are.
 * Called when the process exits.
 */
export function stopRunLog(): void {
  if (!active) return;
  const { log, changes, writes, stop } = active;
  active = undefined;
  stop();
  appendFileSync(
    log,
    `# finished ${new Date().toISOString()}, ${writes} write(s) to CouchDB\n`,
  );
  // on stderr, so output redirected to a file (e.g. `--format csv`) stays clean
  process.stderr.write(
    `\nRun log: ${log}` + (writes > 0 ? `\nChanges: ${changes}` : "") + "\n",
  );
}

/**
 * Add a line to the run log only, not to the terminal, e.g. the answer to a confirmation or the
 * selected orgs.
 */
export function noteInRunLog(text: string): void {
  if (active) appendFileSync(active.log, `# ${text}\n`);
}

/** Add a write to CouchDB to the change journal, right away, so it is complete even after a crash. */
export function recordChange(entry: ChangeEntry): void {
  if (!active) return;
  appendFileSync(active.changes, JSON.stringify(entry) + "\n");
  active.writes++;
}

function deleteOldLogs(dir: string, now: Date): void {
  const limit = now.getTime() - LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  for (const name of readdirSync(dir)) {
    if (!/\.(log|changes\.jsonl)$/.test(name)) continue;
    const path = join(dir, name);
    if (statSync(path).mtime.getTime() < limit) unlinkSync(path);
  }
}

/** the OS user and, if set, the git user (best-effort) */
function whoRan(): string {
  const gitUser = git("config", "user.name");
  const osUser = userInfo().username;
  return gitUser ? `${gitUser} (${osUser})` : osUser;
}

/** the commit of the CLI's code, `-dirty` if it has local changes */
function cliVersion(): string {
  return git("describe", "--always", "--dirty") ?? "unknown";
}

function git(...args: string[]): string | undefined {
  try {
    return (
      execFileSync("git", args, {
        cwd: import.meta.dirname,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() || undefined
    );
  } catch {
    return undefined;
  }
}
