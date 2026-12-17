import { relative } from "node:path";
import { listArticleFiles } from "./article-file.js";
import { type ChatwootClient, hasEditorDraft } from "./chatwoot-client.js";
import { HELP_CENTER_DIR, REPO_ROOT } from "./paths.js";
import { type PushPlan, planPush } from "./push.js";
import { orphanHint } from "./remote-articles.js";

/**
 * Compare the articles in the repository with Chatwoot:
 * which have changes to push, which were edited in Chatwoot, which exist only there.
 */
export async function status(
  client: ChatwootClient,
  ref: string,
): Promise<void> {
  const files = await listArticleFiles(HELP_CENTER_DIR);
  const { plans, orphans, onlyInChatwoot } = await planPush(client, files, {
    ref,
    checkImages: false,
  });
  for (const plan of plans) {
    const draft =
      plan.remote && hasEditorDraft(plan.remote)
        ? " ⚠ with unsaved edits in the Chatwoot editor"
        : "";
    console.log(
      `${relative(REPO_ROOT, plan.article.path)}: ${describe(plan, ref)}${draft}`,
    );
    // what push would refuse, besides missing images (not checked here)
    plan.problems.forEach((problem) => console.log(`  ⚠ ${problem}`));
  }

  for (const orphan of orphans) {
    console.log(`without a file: ${orphanHint(orphan)}`);
  }
  for (const article of onlyInChatwoot) {
    console.log(
      `only in Chatwoot: article ${article.id} "${article.title}" [${article.locale}] (pull)`,
    );
  }
}

function describe({ state, action }: PushPlan, ref: string): string {
  switch (state) {
    case "new":
      return "new, not in Chatwoot yet (push)";
    case "deleted":
      return "deleted in Chatwoot";
    case "in sync":
      return action === "unchanged"
        ? "in sync"
        : action === "retag"
          ? "in sync, but its sync tags are not up to date (push)"
          : `in sync, but its images load from another branch than ${ref} or its link to the original differs (push)`;
    case "local changes":
      return "changes to push";
    case "remote changes":
      return "edited in Chatwoot since the last sync (pull)";
    case "conflict":
      return "changed here and in Chatwoot (pull --force to take Chatwoot's version, push --force to keep this one)";
  }
}
