import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { registerCheckCommand } from "./commands/check.js";
import { registerCouchdbCommand } from "./commands/couchdb.js";
import { registerCredentialsCommand } from "./commands/credentials.js";
import { registerHelpCenterCommand } from "./commands/help-center.js";
import { registerMigrateCommand } from "./commands/migrate.js";
import { registerStatisticsCommand } from "./commands/statistics.js";
import { startRunLog, stopRunLog } from "./lib/run-log.js";

// ─── .env ────────────────────────────────────────────────────────────────────
// Loaded from this file's own directory, not cwd, so it works regardless of
// where `npm run cli` is invoked from. Optional: operators aren't required to
// have one, and vars already set in the shell take precedence over it.
try {
  process.loadEnvFile(join(dirname(fileURLToPath(import.meta.url)), ".env"));
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
}

const program = new Command();
program.name("ndb-core").description("Aam Digital admin CLI").version("1.0.0");

// ─── Global options ──────────────────────────────────────────────────────────

program
  .option("--credentials <path>", "Path to credentials.json")
  .option("--org <orgs>", "Comma-separated org names or URLs")
  .option("--category <category>", "Filter orgs by credential category")
  .option(
    "--exclude-category <category>",
    "Exclude orgs by credential category",
  )
  .option("--verbose", "Show detailed output");

// ─── Run log ─────────────────────────────────────────────────────────────────
// Every command run is logged for auditing, into cli/logs/ (git-ignored): the
// terminal output and a journal of every write to CouchDB (see README).
// Not the credentials commands, which handle passwords.

const LOG_DIR = join(dirname(fileURLToPath(import.meta.url)), "logs");
const UNLOGGED_COMMANDS = ["credentials"];

program.hook("preAction", (_, actionCommand) => {
  const command: string[] = [];
  for (let c: Command | null = actionCommand; c?.parent; c = c.parent) {
    command.unshift(c.name());
  }
  if (UNLOGGED_COMMANDS.includes(command[0])) return;
  startRunLog(
    LOG_DIR,
    new Date(),
    command,
    program.opts(),
    process.argv.slice(2),
  );
  process.on("exit", stopRunLog);
  // Ctrl+C would end the process without its exit handlers
  process.once("SIGINT", () => process.exit(130));
});

// ─── Commands ────────────────────────────────────────────────────────────────

registerCheckCommand(program);
registerMigrateCommand(program);
registerCouchdbCommand(program);
registerCredentialsCommand(program);
registerStatisticsCommand(program);
registerHelpCenterCommand(program);

// ─── Bootstrap ───────────────────────────────────────────────────────────────

program.parse(process.argv);
