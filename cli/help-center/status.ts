import { relative } from "node:path";
import { listArticleFiles } from "./article-file.js";
import type { ChatwootClient } from "./chatwoot-client.js";
import { HELP_CENTER_DIR, REPO_ROOT } from "./paths.js";
import { planPush } from "./push.js";
import { syncHash } from "./sync.js";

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
  const remote = await client.listArticles();
  const localIds = new Set(plans.map((p) => p.article.frontMatter.id));

  for (const { article, action, remote: current } of plans) {
    const rel = relative(REPO_ROOT, article.path);
    const editedInChatwoot =
      current &&
      article.frontMatter.syncHash !==
        syncHash({ ...current, categoryId: current.category?.id });
    const state =
      action === "create"
        ? "new, not in Chatwoot yet"
        : action === "unchanged"
          ? "in sync"
          : editedInChatwoot
            ? "edited in Chatwoot since the last sync (pull)"
            : "changes to push";
    console.log(`${rel}: ${state}`);
  }
  for (const article of remote.filter((a) => !localIds.has(a.id))) {
    console.log(
      `only in Chatwoot: article ${article.id} "${article.title}" [${article.locale}] (pull)`,
    );
  }
}
