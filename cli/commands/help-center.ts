import type { Command } from "commander";
import { access } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  githubRawBaseUrl,
  readArticle,
  resolveImages,
  writeArticle,
} from "../help-center/article-file.js";
import {
  type ArticleInput,
  ChatwootClient,
  chatwootConfigFromEnv,
} from "../help-center/chatwoot-client.js";
import { askConfirmation } from "../lib/prompt.js";

/** the portal's default locale: other locales are linked to its article as translations */
const DEFAULT_LOCALE = "en";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

export function registerHelpCenterCommand(program: Command): void {
  const helpCenter = program
    .command("help-center")
    .description("Manage Help Center articles in Chatwoot (doc/help-center)");

  helpCenter
    .command("push <file>")
    .description(
      "Create or update the article of a Markdown file in Chatwoot " +
        "(e.g. doc/help-center/change-log/en.md)",
    )
    .option(
      "--ref <ref>",
      "git branch or commit on GitHub the images are loaded from",
      "master",
    )
    .option("-y, --yes", "push without asking for confirmation")
    .action(async (file: string, opts: { ref: string; yes?: boolean }) => {
      try {
        await push(file, opts);
      } catch (e) {
        console.error((e as Error).message);
        process.exit(1);
      }
    });
}

async function push(
  file: string,
  opts: { ref: string; yes?: boolean },
): Promise<void> {
  const client = new ChatwootClient(chatwootConfigFromEnv());
  const article = await readArticle(resolve(file));
  const { frontMatter, locale } = article;

  const { body, images } = resolveImages(
    article.body,
    githubRawBaseUrl(relative(REPO_ROOT, article.path), opts.ref),
  );
  const imageProblems = await checkImages(article.path, images);

  const categories = await client.getCategories(locale);
  const category = categories.find((c) => c.slug === frontMatter.category);
  if (!category) {
    throw new Error(
      `Category "${frontMatter.category}" not found for locale "${locale}". ` +
        `Available: ${categories.map((c) => c.slug).join(", ")}`,
    );
  }

  const input: ArticleInput = {
    title: frontMatter.title,
    description: frontMatter.description,
    content: body,
    category_id: category.id,
    locale,
    status: frontMatter.status ?? "draft",
    associated_article_id: await originalArticleId(article.path, locale),
  };

  console.log(
    `${frontMatter.id ? `Update article ${frontMatter.id}` : "Create new article"}: ` +
      `"${input.title}" [${locale}, ${category.name}, ${input.status}]` +
      (input.associated_article_id
        ? `, translation of article ${input.associated_article_id}`
        : ""),
  );
  for (const image of images) {
    console.log(`  image: ${image.url}`);
  }
  for (const problem of imageProblems) {
    console.warn(`  ⚠ ${problem}`);
  }

  if (!opts.yes && !(await askConfirmation("Push to Chatwoot? [y/N]"))) {
    console.log("Cancelled.");
    return;
  }

  const result = frontMatter.id
    ? await client.updateArticle(frontMatter.id, input)
    : await client.createArticle({
        ...input,
        author_id: (await client.getProfile()).id,
      });

  if (result.id !== frontMatter.id || result.slug !== frontMatter.slug) {
    article.frontMatter = { ...frontMatter, id: result.id, slug: result.slug };
    await writeArticle(article);
    console.log(`Saved Chatwoot id and slug in ${relative(REPO_ROOT, file)}`);
  }
  console.log(`Done: article ${result.id} (${result.slug}), ${result.status}`);
}

/**
 * A translation is linked to the article of the default locale in the same folder,
 * which therefore has to be pushed first.
 */
async function originalArticleId(
  articlePath: string,
  locale: string,
): Promise<number | undefined> {
  if (locale === DEFAULT_LOCALE) {
    return undefined;
  }
  const originalPath = join(dirname(articlePath), `${DEFAULT_LOCALE}.md`);
  const original = await readArticle(originalPath).catch(() => undefined);
  if (!original?.frontMatter.id) {
    throw new Error(
      `${relative(REPO_ROOT, originalPath)} has to exist and be pushed before its translations`,
    );
  }
  return original.frontMatter.id;
}

/**
 * Images are loaded from GitHub, so they have to be committed and pushed to
 * the given ref, otherwise the published article shows broken images.
 */
async function checkImages(
  articlePath: string,
  images: { localPath: string; url: string }[],
): Promise<string[]> {
  const problems: string[] = [];
  for (const image of images) {
    try {
      await access(join(dirname(articlePath), image.localPath));
    } catch {
      problems.push(`${image.localPath} does not exist locally`);
      continue;
    }
    const response = await fetch(image.url, { method: "HEAD" });
    if (!response.ok) {
      problems.push(
        `${image.localPath} is not on GitHub yet (${response.status}): commit and push it first`,
      );
    }
  }
  return problems;
}
