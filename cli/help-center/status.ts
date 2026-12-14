import { relative } from "node:path";
import { listArticleFiles } from "./article-file.js";
import type { ChatwootClient } from "./chatwoot-client.js";
import { HELP_CENTER_DIR, REPO_ROOT } from "./paths.js";
import { type PushPlan, planPush } from "./push.js";
import { imageRefs } from "./sync.js";

/**
 * Compare the articles in the repository with Chatwoot:
 * which have changes to push, which were edited in Chatwoot, which exist only there.
 */
export async function status(
  client: ChatwootClient,
  ref: string,
): Promise<void> {
  const files = await listArticleFiles(HELP_CENTER_DIR);
  const plans = await planPush(client, files, {
    ref,
    force: true,
    checkImages: false,
  });
  for (const plan of plans) {
    const draft = plan.remote?.draft_content
      ? " ⚠ with unsaved edits in the Chatwoot editor"
      : "";
    console.log(
      `${relative(REPO_ROOT, plan.article.path)}: ${describe(plan, ref)}${draft}`,
    );
  }

  const localIds = new Set(plans.map((p) => p.article.frontMatter.id));
  for (const article of await client.listArticles()) {
    if (!localIds.has(article.id)) {
      console.log(
        `only in Chatwoot: article ${article.id} "${article.title}" [${article.locale}] (pull)`,
      );
    }
  }
}

function describe(plan: PushPlan, ref: string): string {
  switch (plan.state) {
    case "new":
      return "new, not in Chatwoot yet (push)";
    case "deleted":
      return "deleted in Chatwoot";
    case "in sync":
      return plan.action === "unchanged" || pinnedToCommit(plan)
        ? "in sync"
        : `in sync, but its images load from another branch than ${ref} or its link to the original differs (push)`;
    case "local changes":
      return "changes to push";
    case "remote changes":
      return "edited in Chatwoot since the last sync (pull)";
    case "conflict":
      return "changed here and in Chatwoot (pull --force to take Chatwoot's version, push --force to keep this one)";
  }
}

/**
 * Whether an article in sync differs only in loading its images from a commit
 * (as the push from master does), which stays reachable, unlike a branch.
 */
function pinnedToCommit({ input, remote }: PushPlan): boolean {
  const sameLink =
    (input.associated_article_id ?? null) ===
    (remote?.associated_article_id ?? null);
  const refs = [...imageRefs(remote?.content ?? "")];
  return sameLink && refs.every((ref) => /^[0-9a-f]{40}$/.test(ref));
}
