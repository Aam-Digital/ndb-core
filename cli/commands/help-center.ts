import type { Command } from "commander";
import {
  ChatwootClient,
  chatwootConfigFromEnv,
} from "../help-center/chatwoot-client.js";
import { printLabels } from "../help-center/labels.js";
import { pull } from "../help-center/pull.js";
import { push } from "../help-center/push.js";
import { status } from "../help-center/status.js";
import { askConfirmation } from "../lib/prompt.js";

const REF_OPTION = [
  "--ref <ref>",
  "git branch or commit on GitHub the images are loaded from",
  "master",
] as const;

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
    .option(...REF_OPTION)
    .option(
      "--force",
      "overwrite articles edited in Chatwoot since the last sync",
    )
    .option("-y, --yes", "push without asking for confirmation")
    .option(
      "--skip-problems",
      "push the articles without problems, then fail for the others",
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
          },
        ) => {
          await push(createClient(), paths, opts, askConfirmation);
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
    .option(...REF_OPTION)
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
    } catch (e: unknown) {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    }
  };
}
