import type { Command } from "commander";
import { relative } from "node:path";
import {
  ChatwootClient,
  chatwootConfigFromEnv,
} from "../help-center/chatwoot-client.js";
import { REPO_ROOT } from "../help-center/paths.js";
import { pull } from "../help-center/pull.js";
import {
  categoryLookup,
  executePush,
  expandArticlePaths,
  holdBackTranslations,
  planPush,
  restoreSyncState,
} from "../help-center/push.js";
import { status } from "../help-center/status.js";
import { printLabels } from "../help-center/labels-command.js";
import { askConfirmation } from "../lib/prompt.js";

/** Help Center articles in doc/help-center, see doc/help-center/README.md */
export function registerHelpCenterCommand(program: Command): void {
  const helpCenter = program
    .command("help-center")
    .description("Sync Help Center articles (doc/help-center) with Chatwoot");

  helpCenter
    .command("push <paths...>")
    .description(
      "Create or update the articles of Markdown files or article folders in Chatwoot " +
        "(e.g. doc/help-center/change-log or doc/help-center/change-log/de.md)",
    )
    .option(
      "--ref <ref>",
      "git branch or commit on GitHub the images are loaded from",
      "master",
    )
    .option(
      "--force",
      "overwrite articles edited in Chatwoot since the last sync",
    )
    .option("-y, --yes", "push without asking for confirmation")
    .option(
      "--skip-problems",
      "push the articles without problems, then fail for the others",
    )
    .option(
      "--state-from <ref>",
      "first copy the id, slug and syncHash of the files at this git ref (sync state not merged yet)",
    )
    .action(
      run(
        async (
          paths: string[],
          opts: {
            ref: string;
            force?: boolean;
            yes?: boolean;
            skipProblems?: boolean;
            stateFrom?: string;
          },
        ) => {
          const client = createClient();
          const files = await expandArticlePaths(paths);
          if (opts.stateFrom) {
            for (const file of await restoreSyncState(
              files,
              opts.stateFrom,
              categoryLookup(client),
            )) {
              console.log(`restored sync state: ${relative(REPO_ROOT, file)}`);
            }
          }
          const plans = await planPush(client, files, opts);
          holdBackTranslations(plans);

          for (const { article, input, images, action, problems } of plans) {
            const rel = relative(REPO_ROOT, article.path);
            console.log(
              `${action}: ${rel} "${input.title}" [${input.status}]` +
                (images.length ? `, ${images.length} image(s)` : ""),
            );
            problems.forEach((problem) => console.warn(`  ⚠ ${problem}`));
          }
          const blocked = plans.filter((plan) => plan.problems.length);
          if (blocked.length && !opts.skipProblems) {
            throw new Error("Nothing pushed: fix the problems above first.");
          }
          const pushable = plans.filter((plan) => !plan.problems.length);
          if (pushable.every((plan) => plan.action === "unchanged")) {
            await executePush(client, pushable);
            console.log("Nothing else to push.");
          } else if (
            opts.yes ||
            (await askConfirmation("Push to Chatwoot? [y/N]"))
          ) {
            await executePush(client, pushable);
          } else {
            console.log("Cancelled.");
            return;
          }
          if (blocked.length) {
            throw new Error(
              `Not pushed: ${blocked.length} article(s), see the problems above.`,
            );
          }
        },
      ),
    );

  helpCenter
    .command("pull [articles...]")
    .description(
      "Write the articles from Chatwoot into doc/help-center, with their images " +
        "(all, or only the given article folders or Chatwoot ids)",
    )
    .option(
      "--force",
      "overwrite article files with changes not pushed to Chatwoot yet",
    )
    .action(
      run(async (articles: string[], opts: { force?: boolean }) => {
        await pull(createClient(), { only: articles, force: opts.force });
      }),
    );

  helpCenter
    .command("status")
    .description("Compare the articles in doc/help-center with Chatwoot")
    .option(
      "--ref <ref>",
      "git branch or commit on GitHub the images are loaded from",
      "master",
    )
    .action(
      run(async (opts: { ref: string }) => {
        await status(createClient(), opts.ref);
      }),
    );

  helpCenter
    .command("labels <locale> <texts...>")
    .description(
      "Look up the exact UI labels in a language, given their English text " +
        '(e.g. labels de "View change log" "Children"), from the app\'s translations and the base configs',
    )
    .option("--search", "list all labels containing the texts")
    .option(
      "--refresh",
      "extract the app's texts and download its translations again",
    )
    .action(
      run(
        async (
          locale: string,
          texts: string[],
          opts: { search?: boolean; refresh?: boolean },
        ) => {
          await printLabels(locale, texts, opts);
        },
      ),
    );
}

function createClient(): ChatwootClient {
  return new ChatwootClient(chatwootConfigFromEnv());
}

/** Report an error as a message and exit code, without a stack trace. */
function run<Args extends unknown[]>(
  action: (...args: Args) => Promise<void>,
): (...args: Args) => Promise<void> {
  return async (...args) => {
    try {
      await action(...args);
    } catch (e) {
      console.error((e as Error).message);
      process.exit(1);
    }
  };
}
