import { createHash } from "node:crypto";
import type { ChatwootArticle } from "./chatwoot-client.js";
import { GITHUB_RAW_URL } from "./paths.js";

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
 * Stored in the front matter at each push and pull, to tell at the next sync
 * whether the article changed in the repository, in Chatwoot, or in both.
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
