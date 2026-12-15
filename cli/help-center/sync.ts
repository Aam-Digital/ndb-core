import { createHash } from "node:crypto";
import { relative } from "node:path";
import type { ArticleMeta, ChatwootArticle } from "./chatwoot-client.js";
import { GITHUB_RAW_URL, HELP_CENTER_DIR } from "./paths.js";

/** URLs of this repository's files start with this, followed by the git ref */
const OWN_REPO = `${GITHUB_RAW_URL}/`;

/** The fields of an article that a sync compares, as Chatwoot stores them. */
export interface SyncedFields {
  title: string;
  description?: string | null;
  content: string;
  status?: string;
  categoryId?: number;
  position?: number | null;
}

/** the git ref (after OWN_REPO) of an image URL of this repository's help center */
const IMAGE_REF = /^.+?\/doc\/help-center\//;

/** Replace the git ref of this repository's help center image URLs with "-". */
function withoutImageRef(content: string): string {
  return content
    .split(OWN_REPO)
    .map((part, i) =>
      i === 0 ? part : part.replace(IMAGE_REF, "-/doc/help-center/"),
    )
    .join(OWN_REPO);
}

/** The git refs from which an article loads images of this repository's help center. */
export function imageRefs(content: string): Set<string> {
  return new Set(
    content
      .split(OWN_REPO)
      .slice(1)
      .map((part) =>
        IMAGE_REF.exec(part)?.[0].replace(/\/doc\/help-center\/$/, ""),
      )
      .filter((ref): ref is string => !!ref),
  );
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
    withoutImageRef((fields.content ?? "").trim()),
    fields.status ?? "",
    fields.categoryId ?? "",
    fields.position ?? "",
  ];
  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex")
    .slice(0, 12);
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
 * the article file, the article in Chatwoot and the versions both had at a sync:
 * the last push (tag in Chatwoot) and the last pull (front matter).
 */
export function syncState({
  id,
  saved,
  local,
  remote,
}: {
  /** Chatwoot id of the article, if it was in Chatwoot */
  id?: number;
  saved: (string | undefined)[];
  local: string;
  /** undefined if the article is not in Chatwoot (any more) */
  remote?: string;
}): SyncState {
  if (!id) return "new";
  if (remote === undefined) return "deleted";
  if (local === remote) return "in sync";
  if (saved.includes(remote)) return "local changes";
  if (saved.includes(local)) return "remote changes";
  return "conflict";
}

/**
 * The tags that push sets on an article in Chatwoot (`meta.tags`, only in the page's HTML head):
 * - `src:<folder>/<locale>`: its file, so that an article created by CI is found without an id in the file
 * - `sync:<fingerprint>` of what was pushed, to detect edits made in Chatwoot since
 * - `pulled:<fingerprint>`: the `syncHash` of the file when it was pushed, which is outdated from then on
 *   (see {@link savedSyncHashes})
 */
const TAG_PREFIXES = { source: "src:", hash: "sync:", pulled: "pulled:" };

export interface SyncTags {
  source?: string;
  hash?: string;
  pulled?: string;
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
    pulled: value(TAG_PREFIXES.pulled),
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
 * The fingerprints of the last sync of a file and its article: the one pushed (tag),
 * and the one pulled (front matter), unless it is older than the last push.
 * An outdated syncHash would otherwise take an edit in Chatwoot that restores
 * the pulled version (e.g. unpublishing again) for a change to push over.
 */
export function savedSyncHashes(
  tags: SyncTags,
  fileSyncHash: string | undefined,
): (string | undefined)[] {
  return fileSyncHash === tags.pulled ? [tags.hash] : [tags.hash, fileSyncHash];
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

/** A Markdown image with an absolute URL: `![alt](https://... "title")` */
const ABSOLUTE_IMAGE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)(\s+"[^"]*")?\)/g;

/**
 * An image of this repository's help center, loaded from GitHub at any ref:
 * groups are the article folder, the path within it and the query.
 */
const OWN_IMAGE = /^.+\/doc\/help-center\/([^/]+)\/([^?#]+)(\?[^#]*)?$/;

/**
 * Replace absolute image URLs in an article from Chatwoot with paths relative to its folder:
 * images of this folder hosted on GitHub directly, others through `download`,
 * which saves the image into the folder and returns its file name
 * (or nothing, to keep the URL).
 */
export async function localizeImages(
  content: string,
  folder: string,
  download: (url: string) => Promise<string | undefined>,
): Promise<string> {
  const replacements = new Map<string, string>();
  const seen = new Set<string>();
  for (const [, , url] of content.matchAll(ABSOLUTE_IMAGE)) {
    if (seen.has(url)) continue;
    seen.add(url);
    const own = url.startsWith(OWN_REPO)
      ? OWN_IMAGE.exec(url.slice(OWN_REPO.length))
      : null;
    if (own && own[1] === folder) {
      // the version that push adds to the URL is not part of the file
      const query = new URLSearchParams(own[3] ?? "");
      query.delete("v");
      const rest = query.toString();
      replacements.set(url, own[2] + (rest ? `?${rest}` : ""));
    } else if (!own) {
      // keep options like Chatwoot's `?cw_image_width=300px` on the local path
      const query = new URL(url).search;
      const options = query.includes("cw_image_") ? query : "";
      const fileName = await download(url.replace(options, ""));
      if (fileName) replacements.set(url, fileName + options);
    }
  }
  return content.replace(
    ABSOLUTE_IMAGE,
    (match, alt: string, url: string, title: string | undefined) => {
      const local = replacements.get(url);
      return local ? `![${alt}](${local}${title ?? ""})` : match;
    },
  );
}
