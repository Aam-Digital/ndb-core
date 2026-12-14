import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname } from "node:path";

/**
 * Front matter of a help center article file.
 * `id` and `slug` are set by Chatwoot and written back after the first push.
 */
export interface ArticleFrontMatter {
  title: string;
  /** slug of the Chatwoot category, e.g. "general" */
  category: string;
  status?: "draft" | "published" | "archived";
  description?: string;
  id?: number;
  slug?: string;
}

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
    values[key] = unquote(line.slice(separator + 1).trim());
  }

  for (const required of ["title", "category"]) {
    if (!values[required]) {
      throw new Error(`${path}: front matter needs "${required}"`);
    }
  }

  return {
    path,
    locale: basename(path, ".md"),
    frontMatter: {
      title: values.title,
      category: values.category,
      status: values.status as ArticleFrontMatter["status"],
      description: values.description,
      id: values.id ? Number(values.id) : undefined,
      slug: values.slug,
    },
    body: text.slice(match[0].length),
  };
}

function unquote(value: string): string {
  const quoted = /^(["'])(.*)\1$/.exec(value);
  return quoted ? quoted[2] : value;
}

export function serializeArticle(article: ArticleFile): string {
  const lines = Object.entries(article.frontMatter)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${key}: ${value}`);
  return `---\n${lines.join("\n")}\n---\n${article.body}`;
}

export async function readArticle(path: string): Promise<ArticleFile> {
  return parseArticle(path, await readFile(path, "utf8"));
}

export async function writeArticle(article: ArticleFile): Promise<void> {
  await writeFile(article.path, serializeArticle(article), "utf8");
}

/** A Markdown image with a relative path, e.g. `![Alt](screenshot.png)` */
const RELATIVE_IMAGE =
  /!\[([^\]]*)\]\((?![a-z][a-z0-9+.-]*:|\/|#)([^)\s]+)(\s+"[^"]*")?\)/gi;

export interface ImageReference {
  /** path as written in the Markdown, relative to the article file */
  localPath: string;
  /** absolute URL the published article uses */
  url: string;
}

/**
 * Replaces relative image paths with absolute URLs under `baseUrl`,
 * so the file previews locally and on GitHub but the published article
 * loads the images from where they are hosted.
 */
export function resolveImages(
  body: string,
  baseUrl: string,
): { body: string; images: ImageReference[] } {
  const images: ImageReference[] = [];
  const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
  const resolved = body.replace(
    RELATIVE_IMAGE,
    (_match, alt: string, localPath: string, title: string | undefined) => {
      const url = new URL(localPath, base).href;
      images.push({ localPath, url });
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
  return `https://raw.githubusercontent.com/Aam-Digital/ndb-core/${ref}/${folder}/`;
}
