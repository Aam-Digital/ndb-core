import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  type ArticleFile,
  listArticleFiles,
  readArticle,
} from "./article-file.js";
import type {
  ChatwootArticle,
  ChatwootCategory,
  ChatwootClient,
} from "./chatwoot-client.js";
import { HELP_CENTER_DIR } from "./paths.js";
import { articleSource, syncTags } from "./sync.js";

/**
 * The articles in Chatwoot and the file each belongs to:
 * the file with its id in the front matter, else the file it was pushed from (source tag),
 * unless another file has its id.
 */
export class RemoteArticles {
  private readonly byId: Map<number, ChatwootArticle>;
  private readonly bySource: Map<string, ChatwootArticle>;
  private readonly claimedIds: Set<number | undefined>;
  /** the file of each article in Chatwoot that has one */
  readonly fileById: Map<number, ArticleFile>;

  constructor(
    private readonly all: ChatwootArticle[],
    /** all article files of the repository */
    files: ArticleFile[],
  ) {
    this.byId = new Map(all.map((a) => [a.id, a]));
    this.bySource = new Map(
      all.flatMap((a) => {
        const { source } = syncTags(a.meta);
        return source ? [[source, a]] : [];
      }),
    );
    this.claimedIds = new Set(files.map((f) => f.frontMatter.id));
    this.fileById = new Map(
      files.flatMap((file) => {
        const remote = this.of(file);
        return remote ? [[remote.id, file]] : [];
      }),
    );
  }

  get(id: number): ChatwootArticle | undefined {
    return this.byId.get(id);
  }

  /** the article of a file, if it is in Chatwoot */
  of({ path, frontMatter: { id } }: ArticleFile): ChatwootArticle | undefined {
    if (id) return this.byId.get(id);
    const remote = this.bySource.get(articleSource(path));
    return remote && !this.claimedIds.has(remote.id) ? remote : undefined;
  }

  /**
   * Articles pushed from a file (source tag) that no file belongs to:
   * the folder was renamed or deleted, or the push was from a branch that is not merged.
   */
  orphans(): ChatwootArticle[] {
    return this.withoutFile().filter((a) => syncTags(a.meta).source);
  }

  /** Articles that no file belongs to and that were not pushed from a file: created or untagged in Chatwoot. */
  onlyInChatwoot(): ChatwootArticle[] {
    return this.withoutFile().filter((a) => !syncTags(a.meta).source);
  }

  private withoutFile(): ChatwootArticle[] {
    return this.all.filter((a) => !this.fileById.has(a.id));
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
  const { source } = syncTags(orphan.meta);
  const article = `article ${orphan.id} "${orphan.title}" [${orphan.locale}]`;
  if (existsSync(join(HELP_CENTER_DIR, `${source}.md`))) {
    // e.g. pushed twice from the file at the same time, or the file now has the id of another article
    return (
      `${article} was pushed from ${source}.md, which belongs to another article: ` +
      `if it is a duplicate, delete it in Chatwoot; if it is the file's article, put "id: ${orphan.id}" into the file`
    );
  }
  return (
    `${article} was pushed from ${source}.md, which is not in the repository: if its folder was renamed, ` +
    `add "id: ${orphan.id}" to the renamed file; if it was pushed from a branch that is not merged, ` +
    "merge it or delete the article in Chatwoot; else delete the article in Chatwoot"
  );
}

export type CategoryLookup = (locale: string) => Promise<ChatwootCategory[]>;

/** Categories of each locale, loaded once. */
export function categoryLookup(client: ChatwootClient): CategoryLookup {
  const categories = new Map<string, Promise<ChatwootCategory[]>>();
  return (locale) => {
    if (!categories.has(locale)) {
      categories.set(locale, client.getCategories(locale));
    }
    return categories.get(locale)!;
  };
}
