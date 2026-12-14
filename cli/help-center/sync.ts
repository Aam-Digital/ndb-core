import { createHash } from "node:crypto";

/** The fields of an article that a sync compares, as Chatwoot stores them. */
export interface SyncedFields {
  title: string;
  description?: string | null;
  content: string;
  status?: string;
  categoryId?: number;
  position?: number | null;
}

/**
 * Fingerprint of an article's synced fields.
 * Stored in the front matter at each push and pull: if the article in Chatwoot
 * has a different one at the next push, it was edited there in the meantime.
 */
export function syncHash(fields: SyncedFields): string {
  const normalized = [
    fields.title,
    fields.description ?? "",
    // whitespace around the text makes no difference in the article
    (fields.content ?? "").trim(),
    fields.status ?? "",
    fields.categoryId ?? "",
    fields.position ?? "",
  ];
  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex")
    .slice(0, 12);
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
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "article"
  );
}

/** A Markdown image with an absolute URL: `![alt](https://... "title")` */
const ABSOLUTE_IMAGE = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)(\s+"[^"]*")?\)/g;

/** An image of this repository's help center, loaded from GitHub at any ref */
const OWN_IMAGE =
  /^https:\/\/raw\.githubusercontent\.com\/Aam-Digital\/ndb-core\/.+\/doc\/help-center\/([^/]+)\/([^/?#]+)(\?[^#]*)?$/;

/**
 * Replace absolute image URLs in an article from Chatwoot with paths relative to its folder:
 * images of this folder hosted on GitHub directly, others through `download`,
 * which saves the image into the folder and returns its file name.
 */
export async function localizeImages(
  content: string,
  folder: string,
  download: (url: string) => Promise<string>,
): Promise<string> {
  const replacements = new Map<string, string>();
  for (const [, , url] of content.matchAll(ABSOLUTE_IMAGE)) {
    if (replacements.has(url)) continue;
    const own = OWN_IMAGE.exec(url);
    if (own && own[1] === folder) {
      replacements.set(url, own[2] + (own[3] ?? ""));
    } else if (!own) {
      // keep options like Chatwoot's `?cw_image_width=300px` on the local path
      const query = new URL(url).search;
      const options = query.includes("cw_image_") ? query : "";
      const fileName = await download(url.replace(options, ""));
      replacements.set(url, fileName + options);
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
