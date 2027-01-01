import { writeFile } from "node:fs/promises";
import type { Command } from "commander";
import {
  countMissingFiles,
  findMissingFiles,
  formatMissingFiles,
  formatRecoverableFiles,
  MISSING_FILES_COLUMNS,
  isRecoverable,
  type MissingFilesReport,
  missingFilesRows,
  restoreMissingFiles,
} from "../couchdb/missing-files.js";
import { color, colorErr } from "../lib/colors.js";
import { Couchdb } from "../lib/couchdb-client.js";
import type { SystemCredentials } from "../lib/credentials.js";
import { describeError } from "../lib/describe-error.js";
import { loadEntityConfig } from "../lib/entity-config.js";
import { EntityToString } from "../lib/entity-to-string.js";
import { loadCredentials } from "../lib/load-credentials.js";
import { OrgRunner } from "../lib/org-runner.js";
import { askConfirmation } from "../lib/prompt.js";
import { runInParallel } from "../lib/run-in-parallel.js";
import { formatTsv } from "../lib/tsv.js";

async function runMissingFiles(
  program: Command,
  cmdOpts: {
    output?: string;
    parallel: string;
    detailsFile?: string;
    restore?: boolean;
    yes?: boolean;
  },
): Promise<void> {
  const creds = await loadCredentials(program.opts());
  if (!creds) return process.exit(2);
  const { orgs } = creds;
  const parallel = Math.max(1, Number(cmdOpts.parallel) || 1);

  console.error(
    colorErr("dim", `Scanning ${orgs.length} org(s), ${parallel} at a time…`),
  );
  const results: Record<string, MissingFilesReport | string> = {};
  /** per org, the rows of its missing files, for `--details-file` */
  const detailRows = new Map<string, string[][]>();
  const total = {
    orgs: 0,
    referenced: 0,
    missing: 0,
    recoverable: 0,
    records: 0,
    errors: 0,
  };
  let done = 0;

  await runInParallel(orgs, parallel, async (org) => {
    const label = OrgRunner.orgLabel(org);
    const couchdb = new Couchdb(org.url, org.password, org.username);
    try {
      const entityConfig = await loadEntityConfig(couchdb);
      const report = await findMissingFiles(couchdb, entityConfig, (step) =>
        console.error(colorErr("dim", `  ${org.name ?? org.url}: ${step}`)),
      );
      results[org.url] = report;
      done++;
      const counts = countMissingFiles(report);
      total.referenced += counts.referenced;
      if (counts.missing === 0) {
        console.log(
          `[${done}/${orgs.length}] ${color("green", "✓")} ${label}: ` +
            color("dim", `all ${counts.referenced} file(s) present`),
        );
        return;
      }
      total.orgs++;
      total.missing += counts.missing;
      total.recoverable += counts.recoverable;
      total.records += counts.records;

      const toString = new EntityToString(couchdb, entityConfig);
      const texts = await toString.getTexts(
        report.records.map((r) => r.entityId),
      );
      for (const record of report.records) {
        record.recordText = texts.get(record.entityId);
      }
      const typeLabel = (type: string) => toString.label(type);
      const fieldLabel = (type: string, field: string) =>
        toString.fieldLabel(type, field);
      detailRows.set(
        org.url,
        missingFilesRows(
          report.records,
          typeLabel,
          fieldLabel,
          report.changeLog,
        ),
      );
      console.log(
        [
          `[${done}/${orgs.length}] ${color("red", "✗")} ${color("bold", label)}: ` +
            `${counts.missing} of ${counts.referenced} file(s) missing ` +
            `in ${counts.records} record(s), ${formatRecoverable(counts.recoverable)}`,
          ...formatMissingFiles(report, typeLabel, fieldLabel).map(
            (line) => `      ${line}`,
          ),
          ...(counts.recoverable ? ["      Recoverable:"] : []),
          ...formatRecoverableFiles(report.records, typeLabel, fieldLabel).map(
            (line) => `        ${line}`,
          ),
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
  const affected = orgs.filter((org) => detailRows.has(org.url));
  const failed = orgs.filter((org) => typeof results[org.url] === "string");
  if (affected.length || failed.length) {
    console.log(color("bold", "\nSummary of affected orgs:"));
  }
  for (const org of affected) {
    const counts = countMissingFiles(results[org.url] as MissingFilesReport);
    console.log(
      `  ${OrgRunner.orgLabel(org)}: ` +
        color("red", `${counts.missing} file(s) missing`) +
        ` in ${counts.records} record(s), ${formatRecoverable(counts.recoverable)}`,
    );
  }
  for (const org of failed) {
    console.log(
      `  ${OrgRunner.orgLabel(org)}: ${color("yellow", results[org.url] as string)}`,
    );
  }

  console.log(
    `\n${total.missing} of ${total.referenced} referenced file(s) missing ` +
      `in ${total.records} record(s) of ${total.orgs} org(s), ` +
      formatRecoverable(total.recoverable) +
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
      formatTsv([["Org", ...MISSING_FILES_COLUMNS], ...rows]),
    );
    console.log(
      `${rows.length} missing file(s) written to ${cmdOpts.detailsFile}`,
    );
  }

  if (cmdOpts.restore) {
    await restore(orgs, results, total.recoverable, cmdOpts.yes);
  }
}

/** after confirmation, copy the recoverable files back, one org after the other */
async function restore(
  orgs: SystemCredentials[],
  results: Record<string, MissingFilesReport | string>,
  recoverable: number,
  skipConfirmation = false,
): Promise<void> {
  if (recoverable === 0) {
    console.log("\nNothing to restore.\n");
    return;
  }
  if (!skipConfirmation) {
    const confirmed = await askConfirmation(
      `\nRestore ${recoverable} recoverable file(s) from earlier revisions ` +
        `and record the restores in the audit log? [y/N]`,
    );
    if (!confirmed) {
      console.log("\nAborted.\n");
      return;
    }
  }
  for (const org of orgs) {
    const report = results[org.url];
    if (typeof report === "string" || !report.records.some(isRecoverable)) {
      continue;
    }
    const label = OrgRunner.orgLabel(org);
    try {
      const restored = await restoreMissingFiles(
        new Couchdb(org.url, org.password, org.username),
        report.records,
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
      const files = restored.restored.reduce((n, r) => n + r.files.length, 0);
      console.log(
        `${color("bold", label)}: ${files} file(s) restored in ${restored.restored.length} record(s), ` +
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

function formatRecoverable(recoverable: number): string {
  return color(
    recoverable ? "yellow" : "dim",
    `${recoverable} recoverable from an earlier revision`,
  );
}

/** `couchdb missing-files`: check that the files records reference still exist */
export function registerMissingFilesCommand(
  couchdbCmd: Command,
  program: Command,
): void {
  couchdbCmd
    .command("missing-files")
    .description(
      "Find records whose file fields (dataType file or photo) reference a file that is not in app-attachments",
    )
    .option("--output <file>", "Also write all details as JSON to this file")
    .option("--parallel <n>", "Number of orgs scanned at the same time", "4")
    .option(
      "--details-file <file>",
      "Write each missing file as a tab-separated row to this file: its field, the record's name as the app shows it and the file name",
    )
    .option(
      "--restore",
      "After the scan, copy the recoverable files back from earlier revisions and record it in the audit log (asks for confirmation)",
    )
    .option("--yes", "Skip confirmation")
    .action((cmdOpts) => runMissingFiles(program, cmdOpts));
}
