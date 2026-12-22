import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, relative, resolve } from "node:path";
import {
  type ArticleFile,
  localizeImages,
  readArticle,
  serializeArticle,
} from "./article-file.js";
import {
  type ChatwootArticle,
  type ChatwootClient,
  hasEditorDraft,
} from "./chatwoot-client.js";
import { HELP_CENTER_DIR, localeSuffix, REPO_ROOT } from "./paths.js";
import { articleInput, localSyncHash } from "./push.js";
import {
  type CategoryLookup,
  categoryLookup,
  orphanHint,
  readAllArticles,
  RemoteArticles,
} from "./remote-articles.js";
import {
  articleSource,
  articleState,
  pulledSyncHash,
  sha256,
  syncTags,
} from "./sync.js";

interface PullOptions {
  /** only these articles: article folders (name or path), files or Chatwoot ids (with their translations) */
  only?: string[];
  /** overwrite files with changes that are not pushed yet */
  force?: boolean;
}

/**
 * Write the articles from Chatwoot into the repository, with their images.
 * Files of articles already in the repository (by id, or by the file the article was pushed from) are kept,
 * new ones go into a folder named after the title.
 * Translations go into the folder of the article they translate.
 * Files with changes that are not pushed yet are kept, unless forced.
 */
export async function pull(
  client: ChatwootClient,
  { only, force }: PullOptions = {},
): Promise<void> {
  const files = await readAllArticles();
  const broken = files.flatMap(({ path, problems }) =>
    problems.map((problem) => `${relative(REPO_ROOT, path)}: ${problem}`),
  );
  if (broken.length) {
    throw new Error(`Fix these files first:\n${broken.join("\n")}`);
  }
  const remote = await client.listArticles();
  const remotes = new RemoteArticles(remote, files);
  const localPaths = new Map(
    [...remotes.fileById].map(([id, file]) => [id, file.path]),
  );
  // their file is not in the repository: pulling them would create a second folder
  const orphans = new Set(remotes.orphans().map((o) => o.id));
  const categories = categoryLookup(client);

  // originals first, so their translations find the folder
  const ordered = [...remote].sort(
    (a, b) =>
      Number(!!a.associated_article_id) - Number(!!b.associated_article_id),
  );
  const counts: Record<PullResult, number> = {
    created: 0,
    updated: 0,
    unchanged: 0,
    skipped: 0,
  };

  for (const article of ordered) {
    const orphanOriginal =
      !!article.associated_article_id &&
      orphans.has(article.associated_article_id);
    if (orphans.has(article.id) || orphanOriginal) {
      if (!only?.length || matches(only, article)) {
        console.warn(
          orphans.has(article.id)
            ? `⚠ skipped ${orphanHint(article)}`
            : `⚠ skipped article ${article.id} "${article.title}": a translation of article ${article.associated_article_id}, which was skipped`,
        );
        counts.skipped++;
      }
      orphans.add(article.id);
      continue;
    }
    const path = articlePath(article, localPaths);
    localPaths.set(article.id, path);
    if (only?.length && !matches(only, article, path)) continue;
    counts[await pullArticle(article, path, categories, force)]++;
  }
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  console.log(
    `Pulled ${total} articles: ${counts.created} created, ${counts.updated} updated, ` +
      `${counts.unchanged} unchanged, ${counts.skipped} skipped`,
  );
}

type PullResult = "created" | "updated" | "unchanged" | "skipped";

/** Write one article from Chatwoot into its file, unless the file has changes of its own. */
async function pullArticle(
  article: ChatwootArticle,
  path: string,
  categories: CategoryLookup,
  force = false,
): Promise<PullResult> {
  const rel = relative(REPO_ROOT, path);
  if (hasEditorDraft(article)) {
    console.warn(
      `⚠ ${rel}: the article has unsaved edits in the Chatwoot editor, which are not pulled`,
    );
  }
  const existing = existsSync(path) ? await readArticle(path) : undefined;
  if (existing) {
    const keep = await reasonToKeep(existing, article, categories, force);
    if (keep === "unchanged") return "unchanged";
    if (keep) {
      const hint = keep.forceable ? " (--force to overwrite)" : "";
      console.warn(`⚠ ${rel} ${keep.reason}: skipped${hint}`);
      return "skipped";
    }
  }

  const text = serializeArticle(await toArticleFile(article, path));
  if (existing && text === (await readFile(path, "utf8"))) return "unchanged";
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text, "utf8");
  const result = existing ? "updated" : "created";
  console.log(`${result}: ${rel}`);
  return result;
}

/**
 * Why the file should not be overwritten with the article from Chatwoot:
 * "unchanged" if there is nothing new in Chatwoot, a reason if the file has changes of its own
 * (`forceable`: --force overwrites them) or holds another article, undefined to overwrite it.
 */
export async function reasonToKeep(
  existing: ArticleFile,
  remote: ChatwootArticle,
  categories: CategoryLookup,
  force = false,
): Promise<{ reason: string; forceable: boolean } | "unchanged" | undefined> {
  const { id } = existing.frontMatter;
  if (id && id !== remote.id) {
    // e.g. two translations into the same language: they would overwrite each other
    return {
      reason: `holds article ${id}, not ${remote.id}`,
      forceable: false,
    };
  }
  if (force) return undefined;
  // a file without id is this article only if the article was pushed from it
  const pushedFromHere =
    syncTags(remote.meta).source === articleSource(existing.path);
  if (!id && !pushedFromHere) {
    return {
      reason: `is not linked to article ${remote.id} in Chatwoot (no id)`,
      forceable: true,
    };
  }
  // the ref makes no difference for the comparison
  const { input } = await articleInput(
    existing,
    await categories(existing.locale),
    "master",
    remote,
  );
  const state = articleState(existing, localSyncHash(input), remote);
  if (state === "remote changes") return undefined;
  if (state === "conflict") {
    return {
      reason: "was changed here and in Chatwoot since the last sync",
      forceable: true,
    };
  }
  // in sync, or changes to push
  return "unchanged";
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

  let folder = join(HELP_CENTER_DIR, folderNameFromTitle(article.title));
  if (existsSync(folder)) folder += `-${article.id}`;
  return join(folder, `${article.locale}.md`);
}

/** whether the article is one of `only`: by id, or by folder or path if it has a file */
function matches(
  only: string[],
  article: ChatwootArticle,
  path?: string,
): boolean {
  const ids = [article.id, article.associated_article_id].map(String);
  return only.some(
    (filter) =>
      ids.includes(filter) ||
      (!!path &&
        (filter === relative(HELP_CENTER_DIR, dirname(path)) ||
          [dirname(path), path].includes(resolve(filter)))),
  );
}

async function toArticleFile(
  article: ChatwootArticle,
  path: string,
): Promise<Pick<ArticleFile, "frontMatter" | "body">> {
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
    frontMatter: {
      title: article.title,
      category: article.category?.slug,
      status: article.status,
      description: article.description ?? undefined,
      position: article.position ?? undefined,
      id: article.id,
      syncHash: pulledSyncHash(article),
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
  return async (url: string): Promise<string | undefined> => {
    known ??= await hashFolderImages(folderPath);
    const response = await fetch(url).catch((e: Error) => e);
    if (response instanceof Error || !response.ok) {
      const reason =
        response instanceof Error ? response.message : response.status;
      console.warn(`⚠ downloading ${url} failed (${reason}): kept the URL`);
      return undefined;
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

/**
 * The folder name for an article pulled from Chatwoot: its title as a slug.
 * Not the Chatwoot slug, which keeps the title of the first draft ("1726303879-adding").
 */
export function folderNameFromTitle(title: string): string {
  return (
    title
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "article"
  );
}
