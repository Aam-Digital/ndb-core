import { createHash } from "node:crypto";
import { relative } from "node:path";
import type { ArticleFile } from "./article-file.js";
import type { ArticleMeta, ChatwootArticle } from "./chatwoot-client.js";
import { HELP_CENTER_DIR } from "./paths.js";

/** The fields of an article that a sync compares, as Chatwoot stores them. */
export interface SyncedFields {
  title: string;
  description?: string | null;
  content: string;
  status?: string;
  categoryId?: number;
  position?: number | null;
}

/** the git ref in the image URLs of this repository's help center (under GITHUB_RAW_URL) */
const IMAGE_REF =
  /(?<=https:\/\/raw\.githubusercontent\.com\/Aam-Digital\/ndb-core\/)\S+?(?=\/doc\/help-center\/)/g;

/** The git refs from which an article loads images of this repository's help center. */
export function imageRefs(content: string): Set<string> {
  return new Set(content.match(IMAGE_REF));
}

/**
 * Fingerprint of an article's synced fields.
 * Push stores it in a tag of the article in Chatwoot, pull in the front matter,
 * to tell at the next sync whether the article changed in the repository, in Chatwoot, or in both.
 * The git ref of image URLs is left out: loading the images from another branch is no edit.
 */
export function syncHash(fields: SyncedFields): string {
  const normalized = [
    fields.title,
    fields.description ?? "",
    // whitespace around the text makes no difference in the article
    (fields.content ?? "").trim().replace(IMAGE_REF, "-"),
    fields.status ?? "",
    fields.categoryId ?? "",
    fields.position ?? "",
  ];
  return sha256(JSON.stringify(normalized)).slice(0, 12);
}

/** sha256 of the data as hex string */
export function sha256(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** fingerprint of an article as Chatwoot returns it */
export function remoteSyncHash(article: ChatwootArticle): string {
  return syncHash({ ...article, categoryId: article.category?.id });
}

export type SyncState =
  | "new"
  | "deleted"
  | "in sync"
  | "local changes"
  | "remote changes"
  | "conflict";

/**
 * Where an article changed since the last sync, from the fingerprints of
 * the article file, the article in Chatwoot and the version both had at the last sync
 * (see {@link savedSyncHash}).
 */
export function syncState({
  id,
  saved,
  local,
  remote,
}: {
  /** Chatwoot id of the article, if it was in Chatwoot */
  id?: number;
  saved: string | undefined;
  local: string;
  /** undefined if the article is not in Chatwoot (any more) */
  remote?: string;
}): SyncState {
  if (!id) return "new";
  if (remote === undefined) return "deleted";
  if (local === remote) return "in sync";
  if (saved === remote) return "local changes";
  if (saved === local) return "remote changes";
  return "conflict";
}

/**
 * The tags that push sets on an article in Chatwoot (`meta.tags`, only in the page's HTML head):
 * - `src:<folder>/<locale>`: its file, so that an article created by CI is found without an id in the file
 * - `sync:<fingerprint>` of what was pushed, to detect edits made in Chatwoot since
 * - `push:<id>`: another one for each push, to tell whether a file was pulled before or after it
 */
const TAG_PREFIXES = { source: "src:", hash: "sync:", pushId: "push:" };

export interface SyncTags {
  source?: string;
  hash?: string;
  pushId?: string;
}

/** the source tag value of an article file: `change-log/en` */
export function articleSource(path: string): string {
  return relative(HELP_CENTER_DIR, path)
    .split("\\")
    .join("/")
    .replace(/\.md$/, "");
}

/** the sync tags of an article in Chatwoot */
export function syncTags(meta: ArticleMeta | null | undefined): SyncTags {
  const tags = meta?.tags ?? [];
  const value = (prefix: string) =>
    tags.find((tag) => tag.startsWith(prefix))?.slice(prefix.length);
  return {
    source: value(TAG_PREFIXES.source),
    hash: value(TAG_PREFIXES.hash),
    pushId: value(TAG_PREFIXES.pushId),
  };
}

/** the meta of an article with these sync tags, keeping its other fields and tags */
export function withSyncTags(
  meta: ArticleMeta | null | undefined,
  tags: SyncTags,
): ArticleMeta {
  const prefixes = Object.values(TAG_PREFIXES);
  const others = (meta?.tags ?? []).filter(
    (tag) => !prefixes.some((prefix) => tag.startsWith(prefix)),
  );
  const own = (Object.keys(TAG_PREFIXES) as (keyof SyncTags)[])
    .filter((key) => tags[key])
    .map((key) => `${TAG_PREFIXES[key]}${tags[key]}`);
  return { ...meta, tags: [...others, ...own] };
}

/**
 * The `syncHash` that pull writes into the file: the fingerprint of the article,
 * and the id of the last push it contains (`<fingerprint>@<push id>`).
 */
export function pulledSyncHash(article: ChatwootArticle): string {
  const { pushId } = syncTags(article.meta);
  return remoteSyncHash(article) + (pushId ? `@${pushId}` : "");
}

/**
 * The fingerprint of the last sync of a file and its article:
 * the one pulled (`syncHash` of the file), unless the article was pushed since that pull.
 * By the id of the push, not its fingerprint: the same content may be pushed again.
 */
export function savedSyncHash(
  tags: SyncTags,
  fileSyncHash: string | undefined,
): string | undefined {
  const [pulled, pushId] = fileSyncHash?.split("@") ?? [];
  return pulled && pushId === tags.pushId ? pulled : tags.hash;
}

/**
 * Where a file and its article in Chatwoot changed since the last sync.
 * @param local fingerprint of the article as the file would push it
 */
export function articleState(
  { frontMatter }: ArticleFile,
  local: string,
  remote: ChatwootArticle | undefined,
): SyncState {
  return syncState({
    id: frontMatter.id ?? remote?.id,
    saved: savedSyncHash(syncTags(remote?.meta), frontMatter.syncHash),
    local,
    remote: remote && remoteSyncHash(remote),
  });
}
