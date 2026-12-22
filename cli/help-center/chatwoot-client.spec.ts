import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatwootClient } from "./chatwoot-client";

describe("ChatwootClient", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** answers each listing of article pages with the next of these listings (articles per page) */
  function stubListings(listings: number[][][], count: number) {
    let listing = -1;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const page = Number(new URL(url).searchParams.get("page"));
        if (page === 1) listing++;
        const ids = listings[listing][page - 1] ?? [];
        const body = {
          payload: ids.map((id) => ({ id })),
          meta: { all_articles_count: count },
        };
        return new Response(JSON.stringify(body));
      }),
    );
  }

  const client = new ChatwootClient({
    baseUrl: "https://chatwoot.test",
    accountId: "1",
    portalSlug: "portal",
    token: "token",
  });

  it("lists the articles again when the pages missed one of the count Chatwoot reports", async () => {
    // positions changed while paging: article 2 moved from page 2 to page 1
    stubListings(
      [
        [[1, 3], [3]],
        [[1, 2], [3]],
      ],
      3,
    );

    const ids = (await client.listArticles()).map((a) => a.id);

    expect(ids.sort()).toEqual([1, 2, 3]);
  });

  it("refuses an incomplete list of articles, which push would take for missing ones", async () => {
    stubListings([[[1]], [[1]], [[1]]], 2);

    await expect(client.listArticles()).rejects.toThrow("listed 1 of 2");
  });
});
