import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  ARTICLE_FILE,
  type ArticleFile,
  findUnsupportedImages,
  githubRawBaseUrl,
  type ImageReference,
  listArticleFiles,
  parseArticle,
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
import { DEFAULT_LOCALE, HELP_CENTER_DIR, REPO_ROOT } from "./paths.js";
import {
  imageRefs,
  remoteSyncHash,
  syncHash,
  type SyncState,
  syncState,
} from "./sync.js";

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
  /** where the article changed since the last sync */
  state: SyncState;
  /** reasons the push of this article would go wrong */
  problems: string[];
  /** the article in Chatwoot, if it is there */
  remote?: ChatwootArticle;
}

/**
 * Article files of the given files or folders (an article folder, or a folder of article folders),
 * the default locale first: a translation is linked to it, so it has to be created first.
 */
export async function expandArticlePaths(paths: string[]): Promise<string[]> {
  const files: string[] = [];
  for (const path of paths.map((p) => resolve(p))) {
    if (!(await stat(path)).isDirectory()) {
      files.push(path);
      continue;
    }
    const inFolder = (await readdir(path)).filter((f) => ARTICLE_FILE.test(f));
    files.push(
      ...(inFolder.length
        ? inFolder.map((file) => join(path, file))
        : await listArticleFiles(path)),
    );
  }
  if (!files.length) {
    throw new Error(`No article files (<locale>.md) in ${paths.join(", ")}`);
  }
  const isOriginal = (file: string) =>
    basename(file) === `${DEFAULT_LOCALE}.md`;
  return [...new Set(files)].sort(
    (a, b) => Number(isOriginal(b)) - Number(isOriginal(a)),
  );
}

/**
 * Categories of each locale, loaded once.
 */
export function categoryLookup(client: ChatwootClient) {
  const categories = new Map<string, Promise<ChatwootCategory[]>>();
  return (locale: string): Promise<ChatwootCategory[]> => {
    if (!categories.has(locale)) {
      categories.set(locale, client.getCategories(locale));
    }
    return categories.get(locale)!;
  };
}

/**
 * The article of a file as it would be sent to Chatwoot.
 * Fields missing in the front matter keep their value in Chatwoot.
 */
export async function articleInput(
  article: ArticleFile,
  categories: ChatwootCategory[],
  ref: string,
  remote?: ChatwootArticle,
): Promise<{
  input: ArticleInput;
  images: ImageReference[];
  problems: string[];
}> {
  const { frontMatter, locale } = article;
  const problems: string[] = [];
  const { body, images } = resolveImages(
    article.body,
    githubRawBaseUrl(relative(REPO_ROOT, article.path), ref),
    (localPath) => imageVersion(join(dirname(article.path), localPath)),
  );
  for (const image of findUnsupportedImages(body)) {
    problems.push(
      `unsupported image syntax ${image}: use ![alt text](file.png) with a path relative to the article`,
    );
  }

  const category = categories.find((c) => c.slug === frontMatter.category);
  if (!category) {
    const available = `(available for "${locale}": ${categories.map((c) => c.slug).join(", ")})`;
    problems.push(
      frontMatter.category
        ? `category "${frontMatter.category}" does not exist ${available}`
        : `set a category in the front matter ${available}`,
    );
  }

  const input: ArticleInput = {
    title: frontMatter.title,
    // sent even if empty, to clear a description removed from the file
    description: frontMatter.description ?? "",
    content: body.trim(),
    category_id: category?.id,
    locale,
    status: frontMatter.status ?? remote?.status ?? "draft",
    position: frontMatter.position ?? remote?.position ?? undefined,
  };
  return { input, images, problems };
}

/** a short hash of an image file's content, or undefined if it is missing */
function imageVersion(path: string): string | undefined {
  const file = path.split("?")[0];
  if (!existsSync(file)) return undefined;
  return createHash("sha256")
    .update(new Uint8Array(readFileSync(file)))
    .digest("hex")
    .slice(0, 8);
}

/**
 * Copy the sync state (`id`, `slug`, `syncHash`) of the article files at a git ref into these files,
 * where it is of the same article. The push from master uses it for the sync state not merged yet,
 * so that it does not create articles again. Returns the files changed.
 * - a missing id is always restored;
 * - a `syncHash` only if the file has exactly the content synced there, as a later pull may have saved a newer one.
 * Fails if an article there is in no file here (e.g. a renamed folder), which would be created again.
 */
export async function restoreSyncState(
  files: string[],
  ref: string,
  categories: (locale: string) => Promise<ChatwootCategory[]>,
): Promise<string[]> {
  const saved = savedArticles(ref);
  const restored: string[] = [];
  for (const path of files) {
    const state = saved.get(relative(REPO_ROOT, path).split("\\").join("/"));
    const article = await readArticle(path);
    const { frontMatter } = article;
    if (!state?.id || (frontMatter.id && frontMatter.id !== state.id)) continue;
    if (frontMatter.syncHash === state.syncHash) continue;
    if (frontMatter.id && state.syncHash) {
      const { input } = await articleInput(
        article,
        await categories(article.locale),
        ref,
      );
      if (
        syncHash({ ...input, categoryId: input.category_id }) !== state.syncHash
      ) {
        continue;
      }
    }
    frontMatter.id = state.id;
    frontMatter.slug = state.slug;
    frontMatter.syncHash = state.syncHash;
    await writeArticle(article);
    restored.push(path);
  }

  const ids = new Set(
    (
      await Promise.all(
        (await listArticleFiles(HELP_CENTER_DIR)).map(readArticle),
      )
    ).map((a) => a.frontMatter.id),
  );
  const lost = [...saved].filter(([, state]) => state.id && !ids.has(state.id));
  if (lost.length) {
    throw new Error(
      `the sync state at ${ref} has articles that no file here has: ` +
        lost.map(([path, state]) => `${state.id} (${path})`).join(", ") +
        ". Copy their id, slug and syncHash into the moved files, or delete that branch to discard them.",
    );
  }
  return restored;
}

/** the front matter of the article files at a git ref, by path; fails for an unknown ref */
function savedArticles(ref: string): Map<string, ArticleFile["frontMatter"]> {
  const folder = relative(REPO_ROOT, HELP_CENTER_DIR).split("\\").join("/");
  const paths = execFileSync(
    "git",
    ["ls-tree", "-r", "--name-only", `${ref}^{commit}`, "--", folder],
    { cwd: REPO_ROOT, encoding: "utf8" },
  )
    .split("\n")
    .filter((path) => {
      const [article, file] = path.slice(folder.length + 1).split("/");
      return (
        !article?.startsWith("_") &&
        ARTICLE_FILE.test(file ?? "") &&
        path.split("/").length === folder.split("/").length + 2
      );
    });
  return new Map(
    paths.map((path) => [
      path,
      parseArticle(path, gitShow(ref, path) ?? "").frontMatter,
    ]),
  );
}

/** a file at a git ref, or undefined if it is not there */
function gitShow(ref: string, path: string): string | undefined {
  try {
    return execFileSync("git", ["show", `${ref}:${path}`], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return undefined;
  }
}

/** What pushing each file would do, without changing anything. */
export async function planPush(
  client: ChatwootClient,
  files: string[],
  { ref, force, checkImages = true }: PushOptions,
): Promise<PushPlan[]> {
  const categories = categoryLookup(client);
  const remoteById = new Map(
    (await client.listArticles()).map((a) => [a.id, a]),
  );
  const articles = await Promise.all(files.map((file) => readArticle(file)));
  const pushedOriginals = new Set(
    articles
      .filter((a) => a.locale === DEFAULT_LOCALE)
      .map((a) => dirname(a.path)),
  );

  const plans: PushPlan[] = [];
  for (const article of articles) {
    const { id } = article.frontMatter;
    // a missing article may just have been left out of the paged list: ask for it
    const remote = id
      ? (remoteById.get(id) ?? (await client.getArticle(id)))
      : undefined;
    const plan = await planArticle(
      article,
      remote,
      await categories(article.locale),
      { ref, force, checkImages },
    );
    if (
      plan.original &&
      !plan.original.frontMatter.id &&
      !pushedOriginals.has(dirname(article.path))
    ) {
      plan.problems.push(
        `push ${DEFAULT_LOCALE}.md first (or together with it): the translation is linked to it`,
      );
    }
    if (
      id &&
      articles.some((other) => other !== article && other.frontMatter.id === id)
    ) {
      plan.problems.push(`another file has the same id ${id}`);
    }
    plans.push(plan);
  }
  return plans;
}

async function planArticle(
  article: ArticleFile,
  remote: ChatwootArticle | undefined,
  categories: ChatwootCategory[],
  { ref, force, checkImages = true }: PushOptions,
): Promise<PushPlan & { original?: ArticleFile }> {
  const { frontMatter } = article;
  const { input, images, problems } = await articleInput(
    article,
    categories,
    ref,
    remote,
  );
  if (checkImages) {
    problems.push(...(await findImageProblems(article.path, images)));
  }
  const original = await originalOf(article);
  input.associated_article_id = original?.frontMatter.id;

  if (remote && remote.locale !== article.locale) {
    problems.push(
      `id ${remote.id} belongs to the "${remote.locale}" article "${remote.title}": ` +
        "remove id, slug and syncHash if the file was copied from it",
    );
  }
  const state = syncState({
    id: frontMatter.id,
    saved: frontMatter.syncHash,
    local: syncHash({ ...input, categoryId: input.category_id }),
    remote: remote && remoteSyncHash(remote),
  });
  problems.push(...syncProblems(state, frontMatter.id, force));

  return {
    article,
    input,
    images,
    action:
      state === "in sync" && pinnedToCommit(input, remote)
        ? "unchanged"
        : pushAction(input, remote),
    state,
    problems,
    remote,
    original,
  };
}

/**
 * Hold back the translations of an original that is not pushed for a problem,
 * which would otherwise be pushed without their link to it.
 */
export function holdBackTranslations(plans: PushPlan[]): void {
  const blocked = new Set(
    plans
      .filter((p) => p.article.locale === DEFAULT_LOCALE && p.problems.length)
      .map((p) => dirname(p.article.path)),
  );
  for (const plan of plans) {
    if (
      plan.article.locale !== DEFAULT_LOCALE &&
      blocked.has(dirname(plan.article.path)) &&
      plan.action !== "unchanged" &&
      !plan.problems.length
    ) {
      plan.problems.push(`${DEFAULT_LOCALE}.md of this folder is not pushed`);
    }
  }
}

/** reasons not to push an article in this state */
function syncProblems(
  state: SyncState,
  id: number | undefined,
  force = false,
): string[] {
  if (state === "deleted") {
    return [
      `article ${id} was deleted in Chatwoot: remove id, slug and syncHash from the file to create it again`,
    ];
  }
  if ((state === "remote changes" || state === "conflict") && !force) {
    return [
      "it was edited in Chatwoot since the last sync: pull it first " +
        "(or push --force to overwrite those edits)",
    ];
  }
  return [];
}

function pushAction(
  input: ArticleInput,
  remote: ChatwootArticle | undefined,
): PushPlan["action"] {
  if (!remote) return "create";
  return isUnchanged(input, remote) ? "unchanged" : "update";
}

/**
 * Whether an article in sync loads its images from a commit (as the push from master does)
 * with the same link to the original: no need to point them to another ref,
 * as a commit stays reachable, unlike a branch.
 */
function pinnedToCommit(
  input: ArticleInput,
  remote: ChatwootArticle | undefined,
): boolean {
  const sameLink =
    (input.associated_article_id ?? null) ===
    (remote?.associated_article_id ?? null);
  const refs = [...imageRefs(remote?.content ?? "")];
  return sameLink && refs.every((ref) => /^[0-9a-f]{40}$/.test(ref));
}

/** exactly the same in Chatwoot, image URLs and the link to the original included */
function isUnchanged(input: ArticleInput, remote: ChatwootArticle): boolean {
  const remoteFields = [
    remote.associated_article_id ?? undefined,
    remote.title,
    remote.description ?? "",
    (remote.content ?? "").trim(),
    remote.status,
    remote.category?.id,
    remote.position ?? undefined,
  ];
  const inputFields = [
    input.associated_article_id,
    input.title,
    input.description,
    input.content,
    input.status,
    input.category_id,
    input.position,
  ];
  return remoteFields.every((value, i) => value === inputFields[i]);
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
      if (article.frontMatter.syncHash !== remoteSyncHash(remote!)) {
        await saveSyncState(article, remote!);
      }
      continue;
    }

    const original = await originalOf(article);
    const data = {
      ...input,
      associated_article_id: original?.frontMatter.id,
    };
    let result: ChatwootArticle;
    if (action === "update") {
      result = await client.updateArticle(article.frontMatter.id!, data);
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

/** write what Chatwoot stored (e.g. the position it assigned) into the front matter */
async function saveSyncState(
  article: ArticleFile,
  remote: ChatwootArticle,
): Promise<void> {
  article.frontMatter = {
    ...article.frontMatter,
    title: remote.title,
    category: remote.category?.slug ?? article.frontMatter.category,
    status: remote.status,
    description: remote.description ?? undefined,
    position: remote.position ?? undefined,
    id: remote.id,
    slug: remote.slug,
    syncHash: remoteSyncHash(remote),
  };
  await writeArticle(article);
}

/**
 * The article of the default locale in the same folder, which a translation is linked to.
 * Read at push time, as it may have been created earlier in the same push.
 */
async function originalOf(
  article: ArticleFile,
): Promise<ArticleFile | undefined> {
  if (article.locale === DEFAULT_LOCALE) return undefined;
  const path = join(dirname(article.path), `${DEFAULT_LOCALE}.md`);
  return existsSync(path) ? readArticle(path) : undefined;
}

/**
 * Images are loaded from GitHub, so they have to be committed and pushed to
 * the given ref, otherwise the published article shows broken images.
 */
async function findImageProblems(
  articlePath: string,
  images: ImageReference[],
): Promise<string[]> {
  const problems = await Promise.all(
    images.map(async (image) => {
      const file = image.localPath.split("?")[0];
      if (!existsSync(join(dirname(articlePath), file))) {
        return `image ${file} does not exist`;
      }
      const response = await fetch(image.url, { method: "HEAD" }).catch(
        (e: Error) => e,
      );
      if (response instanceof Error) {
        return `image ${file} could not be checked on GitHub (${response.message}, offline?)`;
      }
      return response.ok
        ? undefined
        : `image ${file} is not on GitHub at this ref yet (${response.status}): commit and push it first`;
    }),
  );
  return problems.filter((p): p is string => !!p);
}
