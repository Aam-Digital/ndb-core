/**
 * Minimal client for the Chatwoot Help Center API.
 * See https://developers.chatwoot.com/api-reference/help-center
 */
export interface ChatwootConfig {
  /** e.g. https://app.chatwoot.com */
  baseUrl: string;
  accountId: string;
  portalSlug: string;
  /** access token of the Chatwoot user, sent as `api_access_token` header */
  token: string;
}

export const ARTICLE_STATUSES = ["draft", "published", "archived"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export interface ChatwootCategory {
  id: number;
  slug: string;
  name: string;
  locale: string;
}

export interface ChatwootArticle {
  id: number;
  title: string;
  description?: string | null;
  status: ArticleStatus;
  locale: string;
  content: string;
  position?: number | null;
  category?: { id: number; slug: string; name: string } | null;
  /** for a translation: the article in the portal's default locale */
  associated_article_id?: number | null;
  /** unpublished edits made in the Chatwoot editor, which an update through the API does not touch */
  draft_title?: string | null;
  draft_content?: string | null;
  meta?: ArticleMeta | null;
}

/** SEO fields of an article; the sync keeps its own tags in `tags` (see sync.ts) */
export interface ArticleMeta {
  title?: string;
  description?: string;
  tags?: string[];
}

export interface ArticleInput {
  title: string;
  content: string;
  description?: string;
  category_id: number;
  locale: string;
  status?: ArticleStatus;
  position?: number;
  /** required when creating: the Chatwoot user shown as author */
  author_id?: number;
  /** for a translation: the id of the article in the default locale (null to remove the link) */
  associated_article_id?: number | null;
  meta?: ArticleMeta;
}

/** whether someone has edits in the Chatwoot editor that are not published yet */
export function hasEditorDraft(article: ChatwootArticle): boolean {
  return !!(article.draft_title || article.draft_content);
}

export function chatwootConfigFromEnv(): ChatwootConfig {
  const env = process.env;
  const missing = ["CHATWOOT_ACCOUNT_ID", "CHATWOOT_API_TOKEN"].filter(
    (key) => !env[key],
  );
  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.join(", ")} (set in shell or cli/.env, see cli/README.md)`,
    );
  }
  return {
    baseUrl: env.CHATWOOT_URL ?? "https://app.chatwoot.com",
    accountId: env.CHATWOOT_ACCOUNT_ID!,
    portalSlug: env.CHATWOOT_PORTAL ?? "aam-digital",
    token: env.CHATWOOT_API_TOKEN!,
  };
}

/** a request Chatwoot answered with an error status */
class ChatwootError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class ChatwootClient {
  constructor(private readonly config: ChatwootConfig) {}

  /** the Chatwoot user the token belongs to */
  async getProfile(): Promise<{ id: number; name: string }> {
    return this.request("GET", "/profile", undefined, false);
  }

  async getCategories(locale: string): Promise<ChatwootCategory[]> {
    return this.request<ChatwootCategory[]>(
      "GET",
      `/categories?locale=${encodeURIComponent(locale)}`,
    );
  }

  /**
   * All articles of the portal, in all locales.
   * Paging can skip an article when the order changes meanwhile (the last updated one is first),
   * so the list is checked against the number of articles Chatwoot reports and loaded again if incomplete:
   * a missing article would be created again by push.
   */
  async listArticles(): Promise<ChatwootArticle[]> {
    for (let attempt = 1; ; attempt++) {
      const { articles, expected } = await this.listArticlePages();
      if (articles.length >= expected) {
        return articles;
      }
      if (attempt === 3) {
        throw new Error(
          `Chatwoot listed ${articles.length} of ${expected} articles, try again later`,
        );
      }
    }
  }

  private async listArticlePages(): Promise<{
    articles: ChatwootArticle[];
    expected: number;
  }> {
    // by id: an article can appear on two pages when the order changes while paging
    const articles = new Map<number, ChatwootArticle>();
    let expected: number | undefined;
    for (let page = 1; ; page++) {
      const json = await this.requestJson<{
        payload: ChatwootArticle[];
        meta?: { all_articles_count?: number };
      }>("GET", `/articles?page=${page}`);
      expected = json.meta?.all_articles_count ?? expected;
      const before = articles.size;
      json.payload.forEach((article) => articles.set(article.id, article));
      // an empty page is the end; a page of known articles only would repeat forever
      if (articles.size === before) {
        if (expected === undefined) {
          throw new Error(
            "Chatwoot did not report the number of articles: cannot check that the list is complete",
          );
        }
        return { articles: [...articles.values()], expected };
      }
    }
  }

  /** one article, or undefined if it does not exist (any more) */
  async getArticle(id: number): Promise<ChatwootArticle | undefined> {
    try {
      return await this.request<ChatwootArticle>("GET", `/articles/${id}`);
    } catch (e) {
      if (e instanceof ChatwootError && e.status === 404) return undefined;
      throw e;
    }
  }

  async createArticle(article: ArticleInput): Promise<ChatwootArticle> {
    return this.request<ChatwootArticle>("POST", `/articles`, article);
  }

  async updateArticle(
    id: number,
    article: Partial<ArticleInput>,
  ): Promise<ChatwootArticle> {
    return this.request<ChatwootArticle>("PATCH", `/articles/${id}`, article);
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    inPortal = true,
  ): Promise<T> {
    const json = await this.requestJson<{ payload?: T } | T>(
      method,
      path,
      body,
      inPortal,
    );
    // Chatwoot wraps most responses in `{ payload: ... }`
    return ((json as { payload?: T })?.payload ?? json) as T;
  }

  private async requestJson<T>(
    method: string,
    path: string,
    body?: unknown,
    inPortal = true,
  ): Promise<T> {
    const { baseUrl, accountId, portalSlug, token } = this.config;
    const url = inPortal
      ? `${baseUrl}/api/v1/accounts/${accountId}/portals/${portalSlug}${path}`
      : `${baseUrl}/api/v1${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        api_access_token: token,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch((e: Error) => {
      const cause = e.cause as { code?: string; message?: string } | undefined;
      throw new Error(
        `Chatwoot ${method} ${path} failed: ${e.message} (${cause?.code ?? cause?.message ?? "no details"})`,
      );
    });
    const text = await response.text();
    if (!response.ok) {
      throw new ChatwootError(
        `Chatwoot ${method} ${path} failed: ${response.status} ${text}`,
        response.status,
      );
    }
    return JSON.parse(text) as T;
  }
}
