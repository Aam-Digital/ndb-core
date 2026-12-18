import { writeFile } from "node:fs/promises";
import type { Command } from "commander";
import {
  deleteOrphanedAttachments,
  findOrphanedAttachments,
} from "../couchdb/cleanup-attachments.js";
import { getConflicts } from "../couchdb/conflicts.js";
import {
  findLostAttachments,
  countLostAttachments,
  formatLostAttachments,
  UNRECOVERABLE_DETAILS_COLUMNS,
  unrecoverableDetailsRows,
  isUnrecoverable,
  type LostAttachments,
  needsRestore,
  restoreLostAttachments,
} from "../couchdb/lost-attachments.js";
import { editEntities, searchEntities } from "../couchdb/search-and-replace.js";
import { color, colorErr } from "../lib/colors.js";
import { Couchdb } from "../lib/couchdb-client.js";
import { describeError } from "../lib/describe-error.js";
import { EntityToString } from "../lib/entity-to-string.js";
import { loadCredentials } from "../lib/load-credentials.js";
import { RecordLinks } from "../lib/record-links.js";
import { OrgRunner, runForAllOrgs } from "../lib/org-runner.js";
import { askConfirmation } from "../lib/prompt.js";
import { runInParallel } from "../lib/run-in-parallel.js";
import { formatTsv } from "../lib/tsv.js";
import { registerMissingFilesCommand } from "./missing-files.js";

async function runSearch(
  program: Command,
  regex: string,
  cmdOpts: any,
): Promise<void> {
  const opts = { ...program.opts(), ...cmdOpts };
  const creds = await loadCredentials(opts);
  if (!creds) return process.exit(2);
  const { orgs } = creds;

  const results = await runForAllOrgs(orgs, async (couchdb) =>
    searchEntities(couchdb, regex, cmdOpts.type as string),
  );
  console.log(JSON.stringify(results, null, 2));
}

async function runEdit(
  program: Command,
  regex: string,
  replace: string,
  cmdOpts: any,
): Promise<void> {
  const opts = { ...program.opts(), ...cmdOpts };
  const creds = await loadCredentials(opts);
  if (!creds) return process.exit(2);
  const { orgs } = creds;

  // Dry-run preview first
  const preview = await runForAllOrgs(orgs, async (couchdb) =>
    editEntities(couchdb, regex, replace, cmdOpts.type as string, true),
  );
  console.log("\nPreview (matched docs):");
  console.log(JSON.stringify(preview, null, 2));

  if (opts.dryRun) return;

  const totalMatches = Object.values(preview).flat().length;
  if (totalMatches === 0) {
    console.log("\nNo matches — nothing to write.\n");
    return;
  }

  if (!opts.yes) {
    const confirmed = await askConfirmation(
      `\nApply edits to ${totalMatches} doc(s)? [y/N]`,
    );
    if (!confirmed) {
      console.log("\nAborted.\n");
      return;
    }
  }

  const results = await runForAllOrgs(orgs, async (couchdb) =>
    editEntities(couchdb, regex, replace, cmdOpts.type as string, false),
  );
  console.log("\nWritten:");
  console.log(JSON.stringify(results, null, 2));
}

async function runCleanupAttachments(
  program: Command,
  cmdOpts: any,
): Promise<void> {
  const opts = { ...program.opts(), ...cmdOpts };
  const creds = await loadCredentials(opts);
  if (!creds) return process.exit(2);
  const { orgs } = creds;

  const preview = await runForAllOrgs(orgs, (couchdb) =>
    findOrphanedAttachments(couchdb),
  );
  console.log("\nOrphaned attachments (no matching entity in app):");
  console.log(JSON.stringify(preview, null, 2));

  if (opts.dryRun) return;

  const totalOrphans = Object.values(preview).flat().length;
  if (totalOrphans === 0) {
    console.log("\nNo orphaned attachments — nothing to delete.\n");
    return;
  }

  if (!opts.yes) {
    const confirmed = await askConfirmation(
      `\nDelete ${totalOrphans} orphaned attachment doc(s)? [y/N]`,
    );
    if (!confirmed) {
      console.log("\nAborted.\n");
      return;
    }
  }

  const results = await runForAllOrgs(orgs, async (couchdb) => {
    const orphans = await findOrphanedAttachments(couchdb);
    return deleteOrphanedAttachments(couchdb, orphans);
  });
  console.log("\nDeleted:");
  console.log(JSON.stringify(results, null, 2));
}

async function runConflicts(program: Command): Promise<void> {
  const opts = program.opts();
  const creds = await loadCredentials(opts);
  if (!creds) return process.exit(2);
  const { orgs } = creds;

  const results = await runForAllOrgs(orgs, (couchdb) => getConflicts(couchdb));
  console.log(JSON.stringify(results, null, 2));
}

async function runLostAttachments(
  program: Command,
  cmdOpts: {
    output?: string;
    parallel: string;
    detailsFile?: string;
    restore?: boolean;
    yes?: boolean;
  },
): Promise<void> {
  const opts = program.opts();
  const creds = await loadCredentials(opts);
  if (!creds) return process.exit(2);
  const { orgs } = creds;
  const parallel = Math.max(1, Number(cmdOpts.parallel) || 1);

  console.error(
    colorErr("dim", `Scanning ${orgs.length} org(s), ${parallel} at a time…`),
  );
  const results: Record<string, LostAttachments[] | string> = {};
  let done = 0;
  const total = {
    orgs: 0,
    lost: 0,
    resolved: 0,
    missing: 0,
    notRecoverable: 0,
    errors: 0,
  };
  /** per org, the rows of its records not recoverable, for `--details-file` */
  const detailRows = new Map<string, string[][]>();
  const countsByOrg = new Map<
    string,
    ReturnType<typeof countLostAttachments>
  >();

  await runInParallel(orgs, parallel, async (org) => {
    const label = OrgRunner.orgLabel(org);
    const couchdb = new Couchdb(org.url, org.password, org.username);
    try {
      const lost = await findLostAttachments(couchdb, (step) =>
        console.error(colorErr("dim", `  ${org.name ?? org.url}: ${step}`)),
      );
      results[org.url] = lost;
      done++;
      if (lost.length === 0) {
        console.log(`[${done}/${orgs.length}] ${color("green", "✓")} ${label}`);
        return;
      }
      if (cmdOpts.detailsFile && lost.some(isUnrecoverable)) {
        detailRows.set(org.url, await describeUnrecoverable(couchdb, lost));
      }
      const counts = countLostAttachments(lost);
      countsByOrg.set(org.url, counts);
      total.orgs++;
      total.lost += counts.lost;
      total.resolved += counts.resolved;
      total.missing += counts.missingRecoverable;
      total.notRecoverable += counts.notRecoverable;
      const mark =
        counts.missingRecoverable || counts.notRecoverable
          ? color("red", "✗")
          : color("green", "✓");
      console.log(
        [
          `[${done}/${orgs.length}] ${mark} ${color("bold", label)}: ` +
            `${counts.lost} record(s) lost their attachments: ` +
            formatCounts(counts),
          ...formatLostAttachments(lost).map((line) => `      ${line}`),
        ].join("\n"),
      );
    } catch (err) {
      const msg = describeError(err);
      results[org.url] = "ERROR: " + msg;
      done++;
      total.errors++;
      console.log(
        `[${done}/${orgs.length}] ${color("yellow", "!")} ${label}: ERROR ${msg}`,
      );
    }
  });

  // summary of the orgs that need attention, in the order of the credentials
  const affected = orgs.filter((org) => {
    const counts = countsByOrg.get(org.url);
    return counts && (counts.missingRecoverable || counts.notRecoverable);
  });
  const failed = orgs.filter((org) => typeof results[org.url] === "string");
  if (affected.length || failed.length) {
    console.log(color("bold", "\nSummary of affected orgs:"));
  }
  for (const org of affected) {
    const counts = countsByOrg.get(org.url)!;
    console.log(
      `  ${OrgRunner.orgLabel(org)}: ${formatMissing(counts)}, ${formatNotRecoverable(counts)}`,
    );
  }
  for (const org of failed) {
    console.log(
      `  ${OrgRunner.orgLabel(org)}: ${color("yellow", results[org.url] as string)}`,
    );
  }

  console.log(
    `\n${total.lost} record(s) with lost attachments in ${total.orgs} org(s): ` +
      formatCounts({ ...total, missingRecoverable: total.missing }) +
      (total.errors ? `, ${total.errors} org(s) failed` : ""),
  );
  if (cmdOpts.output) {
    await writeFile(cmdOpts.output, JSON.stringify(results, null, 2));
    console.log(`Details written to ${cmdOpts.output}`);
  }
  if (cmdOpts.detailsFile) {
    const rows = orgs.flatMap((org) =>
      (detailRows.get(org.url) ?? []).map((row) => [
        org.name ?? org.url,
        ...row,
      ]),
    );
    await writeFile(
      cmdOpts.detailsFile,
      formatTsv([["Org", ...UNRECOVERABLE_DETAILS_COLUMNS], ...rows]),
    );
    console.log(
      `${rows.length} file(s) not recoverable written to ${cmdOpts.detailsFile}`,
    );
  }

  if (!cmdOpts.restore) return;
  if (total.missing === 0) {
    console.log("\nNothing to restore.\n");
    return;
  }
  if (!cmdOpts.yes) {
    const confirmed = await askConfirmation(
      `\nRestore the missing files and record the restores in the audit log ` +
        `(${total.missing} record(s))? [y/N]`,
    );
    if (!confirmed) {
      console.log("\nAborted.\n");
      return;
    }
  }
  for (const org of orgs) {
    const lost = results[org.url];
    if (typeof lost === "string" || !lost.some(needsRestore)) continue;
    const label = OrgRunner.orgLabel(org);
    try {
      const restored = await restoreLostAttachments(
        new Couchdb(org.url, org.password, org.username),
        lost.filter(needsRestore),
        (done, total) => {
          if (done % 25 === 0 || done === total) {
            console.error(
              colorErr(
                "dim",
                `  ${org.name ?? org.url}: ${done}/${total} records`,
              ),
            );
          }
        },
      );
      console.log(
        `${color("bold", label)}: ${restored.restored.length} restored, ` +
          `${restored.unchanged.length} already complete, ` +
          color(
            restored.failed.length ? "red" : "dim",
            `${restored.failed.length} failed`,
          ) +
          `, ${restored.auditRecords} audit record(s) written`,
      );
      for (const { entityId, error } of restored.failed) {
        console.log(`      ${entityId}: ${error}`);
      }
    } catch (err) {
      console.log(`${label}: ${color("red", "ERROR")} ${describeError(err)}`);
    }
  }
}

/**
 * Rows describing the records with files missing and not recoverable, with their text as the app shows it,
 * which is also added to the records (`recordText`) for the JSON output.
 */
async function describeUnrecoverable(
  couchdb: Couchdb,
  lost: LostAttachments[],
): Promise<string[][]> {
  const unrecoverable = lost.filter(isUnrecoverable);
  const toString = await EntityToString.load(couchdb);
  const links = await RecordLinks.load(couchdb);
  const texts = await toString.getTexts(unrecoverable.map((r) => r.entityId));
  for (const record of unrecoverable) {
    record.recordText = texts.get(record.entityId);
  }
  return unrecoverableDetailsRows(unrecoverable, {
    label: (type) => toString.label(type),
    fieldLabel: (type, field) => toString.fieldLabel(type, field),
    link: (entityId) => links.link(entityId),
  });
}

type Counts = ReturnType<typeof countLostAttachments>;

/** e.g. "3 resolved, 2 still missing & recoverable, 1 not recoverable" */
function formatCounts(counts: Omit<Counts, "lost">) {
  return (
    `${counts.resolved} resolved, ${formatMissing(counts)}, ` +
    formatNotRecoverable(counts)
  );
}

function formatMissing(counts: Omit<Counts, "lost">) {
  return color(
    counts.missingRecoverable ? "yellow" : "dim",
    `${counts.missingRecoverable} still missing & recoverable`,
  );
}

function formatNotRecoverable(counts: Omit<Counts, "lost">) {
  return color(
    counts.notRecoverable ? "red" : "dim",
    `${counts.notRecoverable} not recoverable`,
  );
}

export function registerCouchdbCommand(program: Command): void {
  const couchdbCmd = program
    .command("couchdb")
    .description("CouchDB document operations");

  couchdbCmd
    .command("search <regex>")
    .description("Find entities matching a regex")
    .requiredOption("--type <type>", "Entity type prefix (e.g. Child)")
    .action((regex: string, cmdOpts) => runSearch(program, regex, cmdOpts));

  couchdbCmd
    .command("edit <regex> <replace>")
    .description("Regex replace in entities (use --dry-run to preview)")
    .requiredOption("--type <type>", "Entity type prefix")
    .option("--dry-run", "Preview without writing")
    .option("--yes", "Skip confirmation")
    .action((regex: string, replace: string, cmdOpts) =>
      runEdit(program, regex, replace, cmdOpts),
    );

  couchdbCmd
    .command("cleanup-attachments")
    .description(
      "Delete app-attachments docs whose entity no longer exists in app (use --dry-run to preview)",
    )
    .option("--dry-run", "Preview without deleting")
    .option("--yes", "Skip confirmation")
    .action((cmdOpts) => runCleanupAttachments(program, cmdOpts));

  couchdbCmd
    .command("conflicts")
    .description("List conflicted documents across all orgs")
    .action(() => runConflicts(program));

  couchdbCmd
    .command("lost-attachments")
    .description(
      "Find app-attachments docs deleted while their entity still exists in app (--restore to put recoverable files back)",
    )
    .option("--output <file>", "Also write all details as JSON to this file")
    .option("--parallel <n>", "Number of orgs scanned at the same time", "4")
    .option(
      "--details-file <file>",
      "Write each missing file not recoverable as a tab-separated row to this file: its field, the record's name as the app shows it, the file name, whether the record's data is untouched and a link to the record",
    )
    .option(
      "--restore",
      "After the scan, restore the missing files and record it in the audit log (asks for confirmation)",
    )
    .option("--yes", "Skip confirmation")
    .action((cmdOpts) => runLostAttachments(program, cmdOpts));

  registerMissingFilesCommand(couchdbCmd, program);
}
