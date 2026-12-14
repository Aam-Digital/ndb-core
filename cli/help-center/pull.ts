import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, relative } from "node:path";
import {
  type ArticleFile,
  listArticleFiles,
  readArticle,
  serializeArticle,
} from "./article-file.js";
import type { ChatwootArticle, ChatwootClient } from "./chatwoot-client.js";
import { HELP_CENTER_DIR, localeSuffix, REPO_ROOT } from "./paths.js";
import { folderNameFromSlug, localizeImages, syncHash } from "./sync.js";

export interface PullOptions {
  /** only these articles: folder names or Chatwoot ids (with their translations) */
  only?: string[];
  /** overwrite files with uncommitted changes */
  force?: boolean;
}

/**
 * Write the articles from Chatwoot into the repository, with their images.
 * Folders of articles already in the repository are kept, new ones are named after the slug.
 * Translations go into the folder of the article they translate.
 */
export async function pull(
  client: ChatwootClient,
  { only, force }: PullOptions = {},
): Promise<void> {
  const remote = await client.listArticles();
  const localPaths = await indexLocalArticles();

  // originals first, so their translations find the folder
  const ordered = [...remote].sort(
    (a, b) =>
      Number(!!a.associated_article_id) - Number(!!b.associated_article_id),
  );
  const counts = { created: 0, updated: 0, unchanged: 0, skipped: 0 };

  for (const article of ordered) {
    const path = articlePath(article, localPaths);
    localPaths.set(article.id, path);
    if (only?.length && !matches(only, article, path)) continue;

    const rel = relative(REPO_ROOT, path);
    const existing = existsSync(path) ? await readArticle(path) : undefined;
    if (existing?.frontMatter.id && existing.frontMatter.id !== article.id) {
      console.warn(
        `⚠ ${rel} holds article ${existing.frontMatter.id}, not ${article.id}: skipped`,
      );
      counts.skipped++;
      continue;
    }
    if (existing && !force && hasUncommittedChanges(path)) {
      console.warn(
        `⚠ ${rel} has uncommitted changes: skipped (--force to overwrite)`,
      );
      counts.skipped++;
      continue;
    }

    const text = serializeArticle(await toArticleFile(article, path));
    const before = existing ? await readFile(path, "utf8") : undefined;
    if (text === before) {
      counts.unchanged++;
    } else {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, text, "utf8");
      console.log(`${existing ? "updated" : "created"}: ${rel}`);
      counts[existing ? "updated" : "created"]++;
    }
    if (article.draft_content) {
      console.warn(
        `⚠ ${rel}: the article has unpublished edits in the Chatwoot editor, which are not pulled`,
      );
    }
  }
  console.log(
    `Pulled ${remote.length} articles: ${counts.created} created, ${counts.updated} updated, ` +
      `${counts.unchanged} unchanged, ${counts.skipped} skipped`,
  );
}

/** Chatwoot id → path of the article files in the repository */
async function indexLocalArticles(): Promise<Map<number, string>> {
  const index = new Map<number, string>();
  for (const file of await listArticleFiles(HELP_CENTER_DIR)) {
    const { frontMatter } = await readArticle(file);
    if (frontMatter.id) index.set(frontMatter.id, file);
  }
  return index;
}

function articlePath(
  article: ChatwootArticle,
  localPaths: Map<number, string>,
): string {
  const known = localPaths.get(article.id);
  if (known) return known;

  const original = article.associated_article_id
    ? localPaths.get(article.associated_article_id)
    : undefined;
  if (original) return join(dirname(original), `${article.locale}.md`);

  let folder = join(HELP_CENTER_DIR, folderNameFromSlug(article.slug));
  if (existsSync(folder)) folder += `-${article.id}`;
  return join(folder, `${article.locale}.md`);
}

function matches(
  only: string[],
  article: ChatwootArticle,
  path: string,
): boolean {
  const folder = relative(HELP_CENTER_DIR, dirname(path));
  return only.some(
    (filter) =>
      filter === folder ||
      filter === String(article.id) ||
      filter === String(article.associated_article_id),
  );
}

async function toArticleFile(
  article: ChatwootArticle,
  path: string,
): Promise<ArticleFile> {
  const folderPath = dirname(path);
  const content = await localizeImages(
    article.content ?? "",
    relative(HELP_CENTER_DIR, folderPath),
    imageDownloader(folderPath, localeSuffix(article.locale)),
  );
  if (!article.category) {
    console.warn(
      `⚠ ${relative(REPO_ROOT, path)}: article has no category, set one before pushing`,
    );
  }
  return {
    path,
    locale: article.locale,
    frontMatter: {
      title: article.title,
      category: article.category?.slug ?? "",
      status: article.status,
      description: article.description ?? undefined,
      position: article.position ?? undefined,
      id: article.id,
      slug: article.slug,
      syncHash: syncHash({
        ...article,
        categoryId: article.category?.id,
      }),
    },
    body: `\n${content.trim()}\n`,
  };
}

/**
 * Saves an image into the folder as `image-<n><suffix>.<ext>` and returns the file name,
 * or the name of a file in the folder with the same content.
 */
function imageDownloader(folderPath: string, suffix: string) {
  let known: Map<string, string> | undefined;
  return async (url: string): Promise<string> => {
    known ??= await hashFolderImages(folderPath);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Downloading ${url} failed: ${response.status}`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const hash = sha256(bytes);
    const existing = known.get(hash);
    if (existing) return existing;

    const ext =
      extensionOf(response.headers.get("content-type")) ??
      (extname(new URL(url).pathname) || ".png");
    let n = 1;
    while (existsSync(join(folderPath, `image-${n}${suffix}${ext}`))) n++;
    const fileName = `image-${n}${suffix}${ext}`;
    await mkdir(folderPath, { recursive: true });
    await writeFile(join(folderPath, fileName), bytes);
    known.set(hash, fileName);
    return fileName;
  };
}

const IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
};

function extensionOf(contentType: string | null): string | undefined {
  return contentType
    ? IMAGE_TYPES[contentType.split(";")[0].trim()]
    : undefined;
}

async function hashFolderImages(
  folderPath: string,
): Promise<Map<string, string>> {
  const hashes = new Map<string, string>();
  const files = await readdir(folderPath).catch(() => [] as string[]);
  for (const file of files) {
    if (Object.values(IMAGE_TYPES).includes(extname(file).toLowerCase())) {
      const bytes = new Uint8Array(await readFile(join(folderPath, file)));
      hashes.set(sha256(bytes), file);
    }
  }
  return hashes;
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function hasUncommittedChanges(path: string): boolean {
  const status = execFileSync("git", ["status", "--porcelain", "--", path], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  return status.trim() !== "";
}
