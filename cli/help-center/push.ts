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
import { DEFAULT_LOCALE, REPO_ROOT } from "./paths.js";
import {
  categoryLookup,
  orphanHint,
  readAllArticles,
  RemoteArticles,
} from "./remote-articles.js";
import {
  articleSource,
  imageRefs,
  remoteSyncHash,
  savedSyncHash,
  sha256,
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

/**
 * Push the articles of the given files or folders to Chatwoot:
 * print the plan, ask (unless `yes`), push, and fail for articles not pushed.
 * With `skipProblems`, the articles without problems are pushed first.
 */
export async function push(
  client: ChatwootClient,
  paths: string[],
  options: PushOptions & { yes?: boolean; skipProblems?: boolean },
  confirm: (question: string) => Promise<boolean>,
): Promise<void> {
  const files = await expandArticlePaths(paths);
  const { plans, orphans } = await planPush(client, files, options);

  for (const { article, input, images, action, problems } of plans) {
    console.log(
      `${action}: ${relative(REPO_ROOT, article.path)} "${input.title}" [${input.status}]` +
        (images.length ? `, ${images.length} image(s)` : ""),
    );
    problems.forEach((problem) => console.warn(`  ⚠ ${problem}`));
  }
  orphans.forEach((orphan) => console.warn(`⚠ ${orphanHint(orphan)}`));

  const blocked = plans.filter((plan) => plan.problems.length);
  if (blocked.length && !options.skipProblems) {
    throw new Error("Nothing pushed: fix the problems above first.");
  }
  const pushable = plans.filter((plan) => !plan.problems.length);
  let notPushed = blocked.length;
  if (pushable.every((plan) => plan.action === "unchanged")) {
    console.log("Nothing else to push.");
  } else if (options.yes || (await confirm("Push to Chatwoot? [y/N]"))) {
    notPushed += (await executePush(client, pushable)).failed.length;
  } else {
    console.log("Cancelled.");
    return;
  }
  if (notPushed || orphans.length) {
    throw new Error(
      `Not pushed: ${notPushed} article(s); articles without a file: ${orphans.length}. See the warnings above.`,
    );
  }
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
    (file) => imageVersion(join(dirname(article.path), file)),
  );
  for (const image of findUnsupportedImages(body)) {
    problems.push(
      `unsupported image syntax ${image}: use ![alt text](file.png) with a path relative to the article`,
    );
  }

  if (frontMatter.status && !STATUSES.includes(frontMatter.status)) {
    problems.push(
      `status "${frontMatter.status}" is not one of ${STATUSES.join(", ")}`,
    );
  }
  const { position } = frontMatter;
  if (
    position !== undefined &&
    !(Number.isInteger(position) && position >= 0)
  ) {
    problems.push("position has to be a whole number (0 or more)");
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

const STATUSES: string[] = ["draft", "published", "archived"];

/** fingerprint of the article a file would push */
export function localSyncHash(input: ArticleInput): string {
  return syncHash({ ...input, categoryId: input.category_id });
}

/** a short hash of an image file's content, or undefined if it is missing */
function imageVersion(file: string): string | undefined {
  if (!existsSync(file)) return undefined;
  return sha256(new Uint8Array(readFileSync(file))).slice(0, 8);
}

/** What pushing each file would do, without changing anything. */
export async function planPush(
  client: ChatwootClient,
  files: string[],
  options: PushOptions,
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
      options,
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
      // or an article whose tags were removed in Chatwoot
      for (const twin of remotes.withoutFile()) {
        if (
          twin.locale === article.locale &&
          twin.title === article.frontMatter.title
        ) {
          plan.problems.push(
            `article ${twin.id} in Chatwoot has the same title and no file: ` +
              `if it is this article, add "id: ${twin.id}" to the file, else change the title`,
          );
        }
      }
    }
    plans.push(plan);
  }
  holdBackTranslations(plans);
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
  // null removes a link to an original the repository no longer has
  input.associated_article_id =
    original?.id ?? (remote?.associated_article_id ? null : undefined);

  if (remote && remote.locale !== article.locale) {
    problems.push(
      `id ${remote.id} belongs to the "${remote.locale}" article "${remote.title}": ` +
        "remove id and syncHash if the file was copied from it",
    );
  }
  const local = localSyncHash(input);
  const state = syncState({
    id: frontMatter.id ?? remote?.id,
    saved: savedSyncHash(syncTags(remote?.meta), frontMatter),
    local,
    remote: remote && remoteSyncHash(remote),
  });
  problems.push(...syncProblems(state, frontMatter.id, force));
  input.meta = withSyncTags(remote?.meta, {
    source: articleSource(article.path),
    hash: local,
  });
  const action = pushAction(input, remote, state);
  // images of an article that is not sent again were checked when it was
  if (checkImages && (action === "create" || action === "update")) {
    problems.push(...(await findImageProblems(article.path, images)));
  }

  return { article, input, images, action, state, problems, remote };
}

/**
 * Hold back the translations of a new original that is not created for a problem,
 * which would otherwise be pushed without their link to it.
 */
function holdBackTranslations(plans: PushPlan[]): void {
  const blocked = new Set(
    plans
      .filter(
        (p) =>
          p.article.locale === DEFAULT_LOCALE && !p.remote && p.problems.length,
      )
      .map((p) => dirname(p.article.path)),
  );
  for (const plan of plans) {
    if (
      plan.article.locale !== DEFAULT_LOCALE &&
      blocked.has(dirname(plan.article.path)) &&
      plan.action !== "unchanged" &&
      !plan.problems.length
    ) {
      plan.problems.push(
        `${DEFAULT_LOCALE}.md of this folder, which it is linked to, is not created`,
      );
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
  const sameLink =
    (input.associated_article_id ?? null) ===
    (remote.associated_article_id ?? null);
  const pinned = state === "in sync" && sameLink && imagesFromCommit(remote);
  if (!pinned && !isUnchanged(input, remote)) return "update";
  const tagged =
    JSON.stringify(syncTags(remote.meta)) ===
    JSON.stringify(syncTags(input.meta));
  return tagged ? "unchanged" : "retag";
}

/**
 * Whether an article loads its images from a commit (as the push from master does):
 * no need to point them to another ref if it is in sync, as a commit stays reachable, unlike a branch.
 */
function imagesFromCommit(remote: ChatwootArticle): boolean {
  const refs = [...imageRefs(remote.content ?? "")];
  return refs.every((ref) => /^[0-9a-f]{40}$/.test(ref));
}

/** exactly the same in Chatwoot, image URLs and the link to the original included */
function isUnchanged(input: ArticleInput, remote: ChatwootArticle): boolean {
  const remoteFields = [
    remote.associated_article_id ?? null,
    remote.title,
    remote.description ?? "",
    (remote.content ?? "").trim(),
    remote.status,
    remote.category?.id,
    remote.position ?? undefined,
  ];
  const inputFields = [
    input.associated_article_id ?? null,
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
 * An article that fails does not stop the others: its reason is returned in `failed`.
 */
export async function executePush(
  client: ChatwootClient,
  plans: PushPlan[],
): Promise<{ pushed: ChatwootArticle[]; failed: string[] }> {
  let authorId: number | undefined;
  /** folder → id of its original, for translations of an original created in this push */
  const originals = new Map<string, number>();
  const pushed: ChatwootArticle[] = [];
  const failed: string[] = [];
  for (const plan of plans) {
    const { article, action, remote } = plan;
    const folder = dirname(article.path);
    const rel = relative(REPO_ROOT, article.path);
    if (action === "unchanged") {
      if (article.locale === DEFAULT_LOCALE) originals.set(folder, remote!.id);
      continue;
    }
    const data: ArticleInput = { ...plan.input };
    if (article.locale !== DEFAULT_LOCALE) {
      // the original created in this push, else as planned (null: remove a link to a deleted article)
      data.associated_article_id =
        originals.get(folder) ?? data.associated_article_id;
    }
    try {
      const unlinked =
        article.locale !== DEFAULT_LOCALE &&
        typeof data.associated_article_id !== "number" &&
        existsSync(join(folder, `${DEFAULT_LOCALE}.md`));
      if (unlinked) {
        throw new Error(
          `${DEFAULT_LOCALE}.md of this folder, which it is linked to, was not created`,
        );
      }
      const result = await pushArticle(client, plan, data, async () => {
        authorId ??= (await client.getProfile()).id;
        return authorId;
      });
      if (article.locale === DEFAULT_LOCALE) originals.set(folder, result.id);
      pushed.push(result);
      console.log(
        `${{ create: "created", update: "updated", retag: "tagged" }[action]}: ${rel} → article ${result.id} (${result.status})`,
      );
    } catch (e: unknown) {
      const reason = e instanceof Error ? e.message : String(e);
      failed.push(`${rel}: ${reason}`);
      console.warn(`⚠ not pushed: ${rel}: ${reason}`);
    }
  }
  return { pushed, failed };
}

/** Create or update one article, tagged with what Chatwoot stored. */
async function pushArticle(
  client: ChatwootClient,
  { article, input, action, remote }: PushPlan,
  data: ArticleInput,
  author: () => Promise<number>,
): Promise<ChatwootArticle> {
  let result: ChatwootArticle;
  if (action === "create") {
    result = await client.createArticle({ ...data, author_id: await author() });
  } else {
    // the plan compared a snapshot: an edit saved in Chatwoot since then must not be overwritten
    const current = await client.getArticle(remote!.id);
    if (!current || remoteSyncHash(current) !== remoteSyncHash(remote!)) {
      throw new Error(
        "it was edited in Chatwoot during this push: pull it first",
      );
    }
    // keep the other tags and SEO fields as they are now, e.g. a tag added in Chatwoot meanwhile
    const meta = withSyncTags(current.meta, syncTags(input.meta));
    result = await client.updateArticle(
      remote!.id,
      action === "retag" ? { meta } : { ...data, meta },
    );
  }
  // tag what Chatwoot stored, e.g. with the position it assigned to a new article
  const stored = remoteSyncHash(result);
  const tags = syncTags(result.meta);
  if (tags.hash !== stored) {
    if (action !== "create") {
      // (a new article gets a position) else it is pushed again by every push, if Chatwoot keeps changing it
      console.warn(
        `⚠ ${relative(REPO_ROOT, article.path)}: Chatwoot stored the article differently than it was sent`,
      );
    }
    const meta = withSyncTags(result.meta, { ...tags, hash: stored });
    result = await client.updateArticle(result.id, { meta });
  }
  return result;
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
      const { file } = image;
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
