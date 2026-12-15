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

export interface ChatwootCategory {
  id: number;
  slug: string;
  name: string;
  locale: string;
}

export interface ChatwootArticle {
  id: number;
  slug: string;
  title: string;
  description?: string | null;
  status: "draft" | "published" | "archived";
  locale: string;
  content: string;
  position?: number | null;
  category?: { id: number; slug: string; name: string } | null;
  /** for a translation: the article in the portal's default locale */
  associated_article_id?: number | null;
  /** unpublished edits made in the Chatwoot editor */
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
  status?: string;
  position?: number;
  /** required when creating: the Chatwoot user shown as author */
  author_id?: number;
  /** for a translation: the id of the article in the default locale */
  associated_article_id?: number;
  meta?: ArticleMeta;
}

export function chatwootConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ChatwootConfig {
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
export class ChatwootError extends Error {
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

  /** all articles of the portal, in all locales */
  async listArticles(): Promise<ChatwootArticle[]> {
    // by id: the pages are sorted by position, which many articles share,
    // so an article can appear on two pages
    const articles = new Map<number, ChatwootArticle>();
    for (let page = 1; ; page++) {
      const batch = await this.request<ChatwootArticle[]>(
        "GET",
        `/articles?page=${page}`,
      );
      if (batch.length === 0) return [...articles.values()];
      batch.forEach((article) => articles.set(article.id, article));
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
    const json = JSON.parse(text);
    // Chatwoot wraps most responses in `{ payload: ... }`
    return (json?.payload ?? json) as T;
  }
}
