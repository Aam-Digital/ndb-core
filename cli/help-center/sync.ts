import { createHash } from "node:crypto";
import type { ChatwootArticle } from "./chatwoot-client.js";
import { GITHUB_RAW_URL } from "./paths.js";

/** GITHUB_RAW_URL as a regex part */
const OWN_REPO = GITHUB_RAW_URL.replaceAll(/[./]/g, String.raw`\$&`);

/** The fields of an article that a sync compares, as Chatwoot stores them. */
export interface SyncedFields {
  title: string;
  description?: string | null;
  content: string;
  status?: string;
  categoryId?: number;
  position?: number | null;
}

/** the git ref in URLs of this repository's help center images */
const IMAGE_REF = new RegExp(`(${OWN_REPO}/).+?(/doc/help-center/)`, "g");

/**
 * Fingerprint of an article's synced fields.
 * Stored in the front matter at each push and pull, to tell at the next sync
 * whether the article changed in the repository, in Chatwoot, or in both.
 * The git ref of image URLs is left out: loading the images from another branch is no edit.
 */
export function syncHash(fields: SyncedFields): string {
  const normalized = [
    fields.title,
    fields.description ?? "",
    // whitespace around the text makes no difference in the article
    (fields.content ?? "").trim().replace(IMAGE_REF, "$1-$2"),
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
 * the last sync (front matter), the article file and the article in Chatwoot.
 */
export function syncState({
  id,
  saved,
  local,
  remote,
}: {
  /** Chatwoot id in the front matter */
  id?: number;
  saved?: string;
  local: string;
  /** undefined if the article is not in Chatwoot */
  remote?: string;
}): SyncState {
  if (!id) return "new";
  if (remote === undefined) return "deleted";
  if (local === remote) return "in sync";
  if (remote === saved) return "local changes";
  if (local === saved) return "remote changes";
  return "conflict";
}

/**
 * Folder name for an article, from its Chatwoot slug without the timestamp
 * prefix and hash suffix Chatwoot adds: `1741946553-archiving-a-record` → `archiving-a-record`.
 */
export function folderNameFromSlug(slug: string): string {
  return (
    slug
      .replace(/^\d+-/, "")
      .replace(/-[0-9a-f]{8}$/, "")
      .replace(/[^a-z0-9-]+/gi, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "article"
  );
}

/** A Markdown image with an absolute URL: `![alt](https://... "title")` */
const ABSOLUTE_IMAGE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)(\s+"[^"]*")?\)/g;

/**
 * An image of this repository's help center, loaded from GitHub at any ref:
 * groups are the article folder, the path within it and the query.
 */
const OWN_IMAGE = new RegExp(
  `^${OWN_REPO}/.+/doc/help-center/([^/]+)/([^?#]+)(\\?[^#]*)?$`,
);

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
    const own = OWN_IMAGE.exec(url);
    if (own && own[1] === folder) {
      replacements.set(url, own[2] + (own[3] ?? ""));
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
