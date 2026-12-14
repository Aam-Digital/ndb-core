import { existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import {
  type ArticleFile,
  githubRawBaseUrl,
  type ImageReference,
  readArticle,
  resolveImages,
  writeArticle,
} from "./article-file.js";
import type {
  ArticleInput,
  ChatwootArticle,
  ChatwootCategory,
  ChatwootClient,
} from "./chatwoot-client.js";
import { DEFAULT_LOCALE, REPO_ROOT } from "./paths.js";
import { syncHash } from "./sync.js";

export interface PushOptions {
  /** git branch or commit on GitHub that the images are loaded from */
  ref: string;
  /** overwrite articles that were edited in Chatwoot since the last sync */
  force?: boolean;
  /** check that the images exist locally and on GitHub (default: true) */
  checkImages?: boolean;
}

export interface PushPlan {
  article: ArticleFile;
  /** the article as it is sent, except the translation link (set when pushing) */
  input: ArticleInput;
  images: ImageReference[];
  action: "create" | "update" | "unchanged";
  /** reasons the push of this article would go wrong */
  problems: string[];
  /** remote state, for updates */
  remote?: ChatwootArticle;
}

/**
 * Article files of the given files or folders, the default locale first in each folder:
 * a translation is linked to it, so it has to be created first.
 */
export async function expandArticlePaths(paths: string[]): Promise<string[]> {
  const files: string[] = [];
  for (const path of paths.map((p) => resolve(p))) {
    if ((await stat(path)).isDirectory()) {
      const inFolder = (await readdir(path))
        .filter((file) => /^[a-z]{2}(-[A-Z]{2})?\.md$/.test(file))
        .sort((a, b) =>
          a === `${DEFAULT_LOCALE}.md`
            ? -1
            : b === `${DEFAULT_LOCALE}.md`
              ? 1
              : a.localeCompare(b),
        );
      files.push(...inFolder.map((file) => join(path, file)));
    } else {
      files.push(path);
    }
  }
  return files;
}

/** What pushing each file would do, without changing anything. */
export async function planPush(
  client: ChatwootClient,
  files: string[],
  { ref, force, checkImages = true }: PushOptions,
): Promise<PushPlan[]> {
  const categories = new Map<string, ChatwootCategory[]>();
  const plans: PushPlan[] = [];
  for (const file of files) {
    const article = await readArticle(file);
    const { frontMatter, locale } = article;
    const problems: string[] = [];

    const { body, images } = resolveImages(
      article.body,
      githubRawBaseUrl(relative(REPO_ROOT, article.path), ref),
    );
    if (checkImages) {
      problems.push(...(await findImageProblems(article.path, images)));
    }

    if (!categories.has(locale)) {
      categories.set(locale, await client.getCategories(locale));
    }
    const category = categories
      .get(locale)
      .find((c) => c.slug === frontMatter.category);
    if (!category) {
      problems.push(
        `category "${frontMatter.category}" does not exist for "${locale}" ` +
          `(available: ${categories
            .get(locale)
            .map((c) => c.slug)
            .join(", ")})`,
      );
    }

    const input: ArticleInput = {
      title: frontMatter.title,
      description: frontMatter.description,
      content: body.trim(),
      category_id: category?.id,
      locale,
      status: frontMatter.status ?? "draft",
      position: frontMatter.position,
    };

    let action: PushPlan["action"] = "create";
    let remote: ChatwootArticle | undefined;
    if (frontMatter.id) {
      remote = await client.getArticle(frontMatter.id);
      const remoteHash = syncHash({
        ...remote,
        categoryId: remote.category?.id,
      });
      action =
        remoteHash === syncHash({ ...input, categoryId: input.category_id })
          ? "unchanged"
          : "update";
      if (
        action === "update" &&
        remoteHash !== frontMatter.syncHash &&
        !force
      ) {
        problems.push(
          "it was edited in Chatwoot since the last sync: pull it first " +
            "(or push --force to overwrite those edits)",
        );
      }
    }
    plans.push({ article, input, images, action, problems, remote });
  }
  return plans;
}

/** Create or update the article of each plan, and save the sync state in its file. */
export async function executePush(
  client: ChatwootClient,
  plans: PushPlan[],
): Promise<void> {
  let authorId: number | undefined;
  for (const { article, input, action, remote } of plans) {
    const rel = relative(REPO_ROOT, article.path);
    if (action === "unchanged") {
      // the same in Chatwoot already: just record that state, if not yet done
      if (
        article.frontMatter.syncHash !==
        syncHash({ ...remote, categoryId: remote.category?.id })
      ) {
        await saveSyncState(article, remote);
      }
      continue;
    }

    const associated = await originalArticleId(article);
    const data = { ...input, associated_article_id: associated };
    let result: ChatwootArticle;
    if (action === "update") {
      result = await client.updateArticle(article.frontMatter.id, data);
    } else {
      authorId ??= (await client.getProfile()).id;
      result = await client.createArticle({ ...data, author_id: authorId });
    }
    await saveSyncState(article, result);
    console.log(
      `${action === "create" ? "created" : "updated"}: ${rel} → article ${result.id} (${result.status})`,
    );
  }
}

async function saveSyncState(
  article: ArticleFile,
  remote: ChatwootArticle,
): Promise<void> {
  article.frontMatter = {
    ...article.frontMatter,
    id: remote.id,
    slug: remote.slug,
    syncHash: syncHash({ ...remote, categoryId: remote.category?.id }),
  };
  await writeArticle(article);
}

/** the file of the default locale in the article's folder, if this is a translation */
function originalFile(article: ArticleFile): string | undefined {
  if (article.locale === DEFAULT_LOCALE) return undefined;
  const path = join(dirname(article.path), `${DEFAULT_LOCALE}.md`);
  return existsSync(path) ? path : undefined;
}

/**
 * A translation is linked to the article of the default locale in its folder.
 * Read at push time, as that article may have been created earlier in the same push.
 */
async function originalArticleId(
  article: ArticleFile,
): Promise<number | undefined> {
  const path = originalFile(article);
  if (!path) return undefined;
  const { frontMatter } = await readArticle(path);
  if (!frontMatter.id) {
    throw new Error(
      `${relative(REPO_ROOT, path)} has to be pushed before its translation ${relative(REPO_ROOT, article.path)}`,
    );
  }
  return frontMatter.id;
}

/**
 * Images are loaded from GitHub, so they have to be committed and pushed to
 * the given ref, otherwise the published article shows broken images.
 */
async function findImageProblems(
  articlePath: string,
  images: ImageReference[],
): Promise<string[]> {
  const problems: string[] = [];
  for (const image of images) {
    const file = image.localPath.split("?")[0];
    if (!existsSync(join(dirname(articlePath), file))) {
      problems.push(`image ${file} does not exist`);
      continue;
    }
    const response = await fetch(image.url, { method: "HEAD" });
    if (!response.ok) {
      problems.push(
        `image ${file} is not on GitHub at this ref yet (${response.status}): commit and push it first`,
      );
    }
  }
  return problems;
}
