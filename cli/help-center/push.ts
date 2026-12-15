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
  readArticle,
  resolveImages,
} from "./article-file.js";
import type {
  ArticleInput,
  ChatwootArticle,
  ChatwootCategory,
  ChatwootClient,
} from "./chatwoot-client.js";
import { DEFAULT_LOCALE, HELP_CENTER_DIR, REPO_ROOT } from "./paths.js";
import {
  articleSource,
  imageRefs,
  remoteSyncHash,
  savedSyncHashes,
  syncHash,
  type SyncState,
  syncState,
  syncTags,
  withSyncTags,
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
  /** the article as it is sent (a translation of an original created in the same push is linked when pushing) */
  input: ArticleInput;
  images: ImageReference[];
  /** retag: the article is the same, only its sync tags are updated */
  action: "create" | "update" | "retag" | "unchanged";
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
 * The article of a file as it would be sent to Chatwoot, without the sync tags.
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

/** fingerprint of the article a file would push */
export function localSyncHash(input: ArticleInput): string {
  return syncHash({ ...input, categoryId: input.category_id });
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
 * The articles in Chatwoot and the file each belongs to:
 * the file with its id in the front matter, else the file it was pushed from (source tag),
 * unless another file has its id.
 */
export class RemoteArticles {
  private readonly byId: Map<number, ChatwootArticle>;
  private readonly bySource: Map<string, ChatwootArticle>;
  private readonly claimedIds: Set<number>;

  constructor(
    readonly all: ChatwootArticle[],
    /** all article files of the repository */
    private readonly files: ArticleFile[],
    private readonly client?: Pick<ChatwootClient, "getArticle">,
  ) {
    this.byId = new Map(all.map((a) => [a.id, a]));
    this.bySource = new Map(
      all.flatMap((a) => {
        const { source } = syncTags(a.meta);
        return source ? [[source, a]] : [];
      }),
    );
    this.claimedIds = new Set(
      files.flatMap((f) => (f.frontMatter.id ? [f.frontMatter.id] : [])),
    );
  }

  /** the article of a file, if it is in Chatwoot */
  async of(article: ArticleFile): Promise<ChatwootArticle | undefined> {
    const { id } = article.frontMatter;
    if (!id) return this.ofSource(article);
    // a missing article may just have been left out of the paged list: ask for it
    return this.byId.get(id) ?? (await this.client?.getArticle(id));
  }

  private ofSource(article: ArticleFile): ChatwootArticle | undefined {
    const remote = this.bySource.get(articleSource(article.path));
    return remote && !this.claimedIds.has(remote.id) ? remote : undefined;
  }

  /** the file of each article in Chatwoot that has one */
  fileIndex(): Map<number, ArticleFile> {
    const index = new Map<number, ArticleFile>();
    for (const file of this.files) {
      const remote = file.frontMatter.id
        ? this.byId.get(file.frontMatter.id)
        : this.ofSource(file);
      if (remote) index.set(remote.id, file);
    }
    return index;
  }

  /**
   * Articles pushed from a file (source tag) that no file belongs to:
   * the folder was renamed or deleted, or the push was from a branch that is not merged.
   */
  orphans(): ChatwootArticle[] {
    const index = this.fileIndex();
    return this.all.filter(
      (remote) => syncTags(remote.meta).source && !index.has(remote.id),
    );
  }
}

/** all article files in the repository */
export async function readAllArticles(): Promise<ArticleFile[]> {
  return Promise.all(
    (await listArticleFiles(HELP_CENTER_DIR)).map((f) => readArticle(f)),
  );
}

/** what to do about an article without a file */
export function orphanHint(orphan: ChatwootArticle): string {
  return (
    `article ${orphan.id} "${orphan.title}" [${orphan.locale}] was pushed from ` +
    `${syncTags(orphan.meta).source}.md, which is not in the repository: if its folder was renamed, ` +
    `add "id: ${orphan.id}" to the renamed file; if it was pushed from a branch that is not merged, ` +
    "merge it or delete the article in Chatwoot; else delete the article in Chatwoot"
  );
}

/** What pushing each file would do, without changing anything. */
export async function planPush(
  client: ChatwootClient,
  files: string[],
  { ref, force, checkImages = true }: PushOptions,
): Promise<{ plans: PushPlan[]; orphans: ChatwootArticle[] }> {
  const categories = categoryLookup(client);
  const articles = await Promise.all(files.map((file) => readArticle(file)));
  const byPath = new Map(
    [...(await readAllArticles()), ...articles].map((a) => [a.path, a]),
  );
  const allArticles = [...byPath.values()];
  const remotes = new RemoteArticles(
    await client.listArticles(),
    allArticles,
    client,
  );
  const orphans = remotes.orphans();
  const pushed = new Set(articles.map((a) => a.path));

  const plans: PushPlan[] = [];
  for (const article of articles) {
    const remote = await remotes.of(article);
    const original = await originalOf(article, remotes);
    const plan = await planArticle(
      article,
      remote,
      original?.remote,
      await categories(article.locale),
      { ref, force, checkImages },
    );
    if (original && !original.remote && !pushed.has(original.article.path)) {
      plan.problems.push(
        `push ${DEFAULT_LOCALE}.md first (or together with it): the translation is linked to it`,
      );
    }
    const { id } = article.frontMatter;
    const sameId = allArticles.find(
      (other) => other.path !== article.path && other.frontMatter.id === id,
    );
    if (id && sameId) {
      plan.problems.push(
        `${relative(REPO_ROOT, sameId.path)} has the same id ${id}`,
      );
    }
    if (plan.action === "create") {
      // the new article may be the orphan's file, in a renamed folder
      for (const orphan of orphans.filter((o) => o.locale === article.locale)) {
        plan.problems.push(orphanHint(orphan));
      }
    }
    plans.push(plan);
  }
  return { plans, orphans };
}

async function planArticle(
  article: ArticleFile,
  remote: ChatwootArticle | undefined,
  original: ChatwootArticle | undefined,
  categories: ChatwootCategory[],
  { ref, force, checkImages = true }: PushOptions,
): Promise<PushPlan> {
  const { frontMatter } = article;
  const { input, images, problems } = await articleInput(
    article,
    categories,
    ref,
    remote,
  );
  input.associated_article_id = original?.id;

  if (remote && remote.locale !== article.locale) {
    problems.push(
      `id ${remote.id} belongs to the "${remote.locale}" article "${remote.title}": ` +
        "remove id and syncHash if the file was copied from it",
    );
  }
  const local = localSyncHash(input);
  const state = syncState({
    id: frontMatter.id ?? remote?.id,
    saved: savedSyncHashes(syncTags(remote?.meta), frontMatter.syncHash),
    local,
    remote: remote && remoteSyncHash(remote),
  });
  problems.push(...syncProblems(state, frontMatter.id, force));
  input.meta = withSyncTags(remote?.meta, {
    source: articleSource(article.path),
    hash: local,
    pulled: frontMatter.syncHash,
  });
  const action = pushAction(input, remote, state);
  // images of an article that is not sent again were checked when it was
  if (checkImages && (action === "create" || action === "update")) {
    problems.push(...(await findImageProblems(article.path, images)));
  }

  return { article, input, images, action, state, problems, remote };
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
      `article ${id} was deleted in Chatwoot: remove id and syncHash from the file to create it again`,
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
  state: SyncState,
): PushPlan["action"] {
  if (!remote) return "create";
  const pinned = state === "in sync" && pinnedToCommit(input, remote);
  if (!pinned && !isUnchanged(input, remote)) return "update";
  const tagged =
    JSON.stringify(syncTags(remote.meta)) ===
    JSON.stringify(syncTags(input.meta));
  return tagged ? "unchanged" : "retag";
}

/**
 * Whether an article in sync loads its images from a commit (as the push from master does)
 * with the same link to the original: no need to point them to another ref,
 * as a commit stays reachable, unlike a branch.
 */
function pinnedToCommit(input: ArticleInput, remote: ChatwootArticle): boolean {
  const sameLink =
    (input.associated_article_id ?? null) ===
    (remote.associated_article_id ?? null);
  const refs = [...imageRefs(remote.content ?? "")];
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

/**
 * Create or update the article of each plan, with the sync tags. Writes no files.
 * Returns the articles as Chatwoot stored them.
 */
export async function executePush(
  client: ChatwootClient,
  plans: PushPlan[],
): Promise<ChatwootArticle[]> {
  let authorId: number | undefined;
  /** folder → id of its original, for translations of an original created in this push */
  const originals = new Map<string, number>();
  const results: ChatwootArticle[] = [];
  for (const { article, input, action, remote } of plans) {
    const folder = dirname(article.path);
    if (action === "unchanged") {
      if (article.locale === DEFAULT_LOCALE) originals.set(folder, remote!.id);
      continue;
    }
    const data: ArticleInput = { ...input };
    if (article.locale !== DEFAULT_LOCALE) {
      data.associated_article_id ??= originals.get(folder);
    }
    let result: ChatwootArticle;
    if (action === "retag") {
      result = await client.updateArticle(remote!.id, { meta: input.meta });
    } else if (action === "update") {
      result = await client.updateArticle(remote!.id, data);
    } else {
      authorId ??= (await client.getProfile()).id;
      result = await client.createArticle({ ...data, author_id: authorId });
    }
    // tag what Chatwoot stored, e.g. with the position it assigned to a new article
    const stored = remoteSyncHash(result);
    const tags = syncTags(result.meta);
    if (tags.hash !== stored) {
      const meta = withSyncTags(result.meta, { ...tags, hash: stored });
      result = await client.updateArticle(result.id, { meta });
    }
    if (article.locale === DEFAULT_LOCALE) originals.set(folder, result.id);
    results.push(result);
    console.log(
      `${{ create: "created", update: "updated", retag: "tagged" }[action]}: ${relative(REPO_ROOT, article.path)} → article ${result.id} (${result.status})`,
    );
  }
  return results;
}

/** The file of the default locale in the same folder, which a translation is linked to, and its article. */
async function originalOf(
  article: ArticleFile,
  remotes: RemoteArticles,
): Promise<
  { article: ArticleFile; remote: ChatwootArticle | undefined } | undefined
> {
  if (article.locale === DEFAULT_LOCALE) return undefined;
  const path = join(dirname(article.path), `${DEFAULT_LOCALE}.md`);
  if (!existsSync(path)) return undefined;
  const original = await readArticle(path);
  return { article: original, remote: await remotes.of(original) };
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
