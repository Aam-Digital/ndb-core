import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { GITHUB_RAW_URL } from "./paths.js";

/** Front matter of a help center article file. */
export interface ArticleFrontMatter {
  title: string;
  /** slug of the Chatwoot category, e.g. "general" (required to push) */
  category?: string;
  status?: "draft" | "published" | "archived";
  description?: string;
  /** order within the category */
  position?: number;
  /** Chatwoot id of the article, written by pull (an article pushed without it is found by its tag) */
  id?: number;
  /** fingerprint of the article in Chatwoot when it was pulled, written by pull, to detect edits made there since */
  syncHash?: string;
  /** the `sync:` tag of the article in Chatwoot when it was pulled, written by pull, to tell whether it was pushed since */
  pushHash?: string;
}

/** e.g. `en.md`, `de.md`, `pt_BR.md` (named like the Chatwoot locale) */
export const ARTICLE_FILE = /^[a-z]{2}([-_][A-Z]{2})?\.md$/;

export interface ArticleFile {
  path: string;
  /** taken from the file name, e.g. `en.md` → "en" */
  locale: string;
  frontMatter: ArticleFrontMatter;
  body: string;
}

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n?/;

/**
 * Parses the simple `key: value` front matter we use for articles.
 * Not a full YAML parser: one key per line, values are plain strings or numbers.
 */
export function parseArticle(path: string, text: string): ArticleFile {
  const match = FRONT_MATTER.exec(text);
  if (!match) {
    throw new Error(`${path}: missing front matter (--- ... ---)`);
  }

  const values: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const separator = line.indexOf(":");
    if (separator < 0) {
      throw new Error(`${path}: invalid front matter line "${line}"`);
    }
    const key = line.slice(0, separator).trim();
    values[key] = parseValue(line.slice(separator + 1).trim());
  }

  // a missing category is reported when pushing, so the file can still be pulled and compared
  if (!values.title) {
    throw new Error(`${path}: front matter needs "title"`);
  }
  if (values.id && !/^\d+$/.test(values.id)) {
    throw new Error(`${path}: "id" has to be the number of a Chatwoot article`);
  }

  return {
    path,
    locale: basename(path, ".md"),
    frontMatter: {
      title: values.title,
      category: values.category,
      status: values.status as ArticleFrontMatter["status"],
      description: values.description,
      position: values.position ? Number(values.position) : undefined,
      id: values.id ? Number(values.id) : undefined,
      syncHash: values.syncHash,
      pushHash: values.pushHash,
    },
    body: text.slice(match[0].length),
  };
}

/** a value as YAML writes it: plain, "double-quoted" (JSON escapes) or 'single-quoted' */
function parseValue(value: string): string {
  if (value.startsWith('"')) {
    return JSON.parse(value) as string;
  }
  const singleQuoted = /^'(.*)'$/.exec(value);
  return singleQuoted ? singleQuoted[1].replaceAll("''", "'") : value;
}

/** quote a value that YAML would not read back as the same plain string */
function formatValue(value: string | number): string {
  const text = String(value);
  const needsQuotes =
    text !== text.trim() ||
    text.includes("\n") ||
    /(?:^[-?:,[\]{}#&*!|>'"%@`])|: | #/.test(text);
  return needsQuotes ? JSON.stringify(text) : text;
}

export function serializeArticle(article: ArticleFile): string {
  const lines = Object.entries(article.frontMatter)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${key}: ${formatValue(value as string | number)}`);
  return `---\n${lines.join("\n")}\n---\n${article.body}`;
}

export async function readArticle(path: string): Promise<ArticleFile> {
  // also with Windows line endings (git autocrlf)
  const text = (await readFile(path, "utf8")).replace(/\r\n/g, "\n");
  return parseArticle(path, text);
}

/**
 * The article files in `root`: one folder per article,
 * one `<locale>.md` per language (folders starting with `_` are tooling).
 */
export async function listArticleFiles(root: string): Promise<string[]> {
  const folders = await readdir(root, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const folder of folders) {
    if (!folder.isDirectory() || folder.name.startsWith("_")) continue;
    for (const file of await readdir(join(root, folder.name))) {
      if (ARTICLE_FILE.test(file)) files.push(join(root, folder.name, file));
    }
  }
  return files.sort((a, b) => a.localeCompare(b));
}

/** A Markdown image with a relative path, e.g. `![Alt](screenshot.png)` */
const RELATIVE_IMAGE =
  /!\[([^\]]*)\]\((?![a-z][a-z0-9+.-]*:|\/|#)([^)\s]+)(\s+"[^"]*")?\)/gi;

/**
 * Images that resolveImages() does not handle, written as HTML, as a reference
 * (`![alt][ref]`) or in another form the pattern above does not match.
 */
export function findUnsupportedImages(resolvedBody: string): string[] {
  const unsupported = [
    ...resolvedBody.matchAll(
      /!\[[^\]]*\](?:\((?!https?:\/\/)[^)]*\)|\[[^\]]*\])/g,
    ),
    ...resolvedBody.matchAll(/<img\b[^>]*\bsrc=["']?(?!https?:\/\/)[^>]*>/gi),
  ];
  return unsupported.map(([match]) => match);
}

export interface ImageReference {
  /** path as written in the Markdown, relative to the article file */
  localPath: string;
  /** the path of the image file: without options like `?cw_image_width=300px`, decoded */
  file: string;
  /** absolute URL the published article uses */
  url: string;
}

/**
 * Replaces relative image paths with absolute URLs under `baseUrl`,
 * so the file previews locally and on GitHub but the published article
 * loads the images from where they are hosted.
 * @param version a version of the image file, added to its URL (`?v=`),
 *        so that a changed image changes the article
 */
export function resolveImages(
  body: string,
  baseUrl: string,
  version: (file: string) => string | undefined = () => undefined,
): { body: string; images: ImageReference[] } {
  const images: ImageReference[] = [];
  const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  const resolved = body.replace(
    RELATIVE_IMAGE,
    (_match, alt: string, localPath: string, title: string | undefined) => {
      // the file name, without options like `?cw_image_width=300px` and URL encoding
      const file = decodeURIComponent(localPath.split(/[?#]/)[0]);
      const resolvedUrl = new URL(localPath, base);
      const v = version(file);
      if (v) resolvedUrl.searchParams.set("v", v);
      const url = resolvedUrl.href;
      images.push({ localPath, file, url });
      return `![${alt}](${url}${title ?? ""})`;
    },
  );
  return { body: resolved, images };
}

/**
 * URL of the folder of the article file in the GitHub repository at `ref`.
 * @param repoRelativePath path of the article file relative to the repository root
 */
export function githubRawBaseUrl(
  repoRelativePath: string,
  ref: string,
): string {
  const folder = dirname(repoRelativePath).split("\\").join("/");
  return `${GITHUB_RAW_URL}/${ref}/${folder}/`;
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
    const own = url.startsWith(`${GITHUB_RAW_URL}/`)
      ? OWN_IMAGE.exec(url.slice(GITHUB_RAW_URL.length + 1))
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
