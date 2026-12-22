import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readArticle } from "./article-file";
import type {
  ArticleInput,
  ChatwootArticle,
  ChatwootCategory,
  ChatwootClient,
} from "./chatwoot-client";
import { HELP_CENTER_DIR } from "./paths";
import { reasonToKeep } from "./pull";
import { articleInput, executePush, localSyncHash, planPush } from "./push";
import { articleSource, remoteSyncHash, syncTags, withSyncTags } from "./sync";

const CATEGORY: ChatwootCategory = {
  id: 1,
  slug: "general",
  name: "General",
  locale: "en",
};
const COMMIT = "0123456789abcdef0123456789abcdef01234567";

function chatwootArticle(
  overrides: Partial<ChatwootArticle> = {},
): ChatwootArticle {
  return {
    id: 10,
    title: "Original",
    content: "Text",
    description: "",
    status: "draft",
    locale: "en",
    position: 10,
    category: CATEGORY,
    associated_article_id: null,
    ...overrides,
  } as ChatwootArticle;
}

/** the article as push left it: tagged with its file and its fingerprint (by default: of itself) */
function pushedFrom(
  path: string,
  article: ChatwootArticle,
  hash = remoteSyncHash(article),
): ChatwootArticle {
  return {
    ...article,
    meta: withSyncTags(article.meta, {
      source: articleSource(path),
      hash,
      pushId: "1",
    }),
  };
}

/**
 * A client that knows these articles (as `listed` when the push starts),
 * and stores what is created or updated like Chatwoot (assigning a position).
 */
function fakeClient(articles: ChatwootArticle[], listed = articles) {
  const stored = new Map(articles.map((a) => [a.id, a]));
  const store = (id: number, input: Partial<ArticleInput>) => {
    const { category_id, ...fields } = input;
    const article = {
      ...chatwootArticle({ id, position: undefined }),
      ...stored.get(id),
      ...fields,
      ...(category_id ? { category: CATEGORY } : {}),
    } as ChatwootArticle;
    article.position ??= 7;
    stored.set(id, article);
    return article;
  };
  let nextId = 100;
  return {
    stored,
    listArticles: async () => listed,
    getArticle: async (id: number) => articles.find((a) => a.id === id),
    getCategories: async () => [CATEGORY],
    getProfile: async () => ({ id: 1, name: "Bot" }),
    createArticle: async (input: ArticleInput) => store(nextId++, input),
    updateArticle: async (id: number, input: Partial<ArticleInput>) =>
      store(id, input),
  };
}

describe("help center sync between files and Chatwoot", () => {
  let folder: string;

  beforeEach(async () => {
    // in doc/help-center, as image URLs and sources depend on that ("_": not an article folder)
    folder = await mkdtemp(join(HELP_CENTER_DIR, "_spec-"));
  });
  afterEach(() => rm(folder, { recursive: true }));

  async function articleFile(
    locale: string,
    frontMatter: string,
    body = "Text",
    header = "title: Original\ncategory: general\nstatus: draft\nposition: 10",
    subfolder = "",
  ): Promise<string> {
    await mkdir(join(folder, subfolder), { recursive: true });
    const path = join(folder, subfolder, `${locale}.md`);
    await writeFile(path, `---\n${header}\n${frontMatter}\n---\n${body}\n`);
    return path;
  }

  /** the fingerprint of the article as the file would push it */
  async function localHash(path: string, ref = "master"): Promise<string> {
    const { input } = await articleInput(
      await readArticle(path),
      [CATEGORY],
      ref,
    );
    return localSyncHash(input);
  }

  async function plan(client: ReturnType<typeof fakeClient>, files: string[]) {
    return planPush(client as unknown as ChatwootClient, files, {
      ref: "master",
      checkImages: false,
    });
  }

  it("refuses to push a translation that was copied with the id of the original", async () => {
    const en = await articleFile("en", "id: 10");
    const de = await articleFile("de", "id: 10");

    const { plans } = await plan(fakeClient([chatwootArticle()]), [en, de]);

    expect(plans[1].problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('belongs to the "en" article'),
        expect.stringContaining("has the same id 10"),
      ]),
    );
  });

  it("links a translation to its original, even with no other change", async () => {
    const en = await articleFile("en", "id: 10");
    const de = await articleFile("de", "id: 11");
    const remoteDe = pushedFrom(de, chatwootArticle({ id: 11, locale: "de" }));

    const { plans } = await plan(
      fakeClient([pushedFrom(en, chatwootArticle()), remoteDe]),
      [en, de],
    );

    expect(plans[1].action).toBe("update");
    expect(plans[1].input.associated_article_id).toBe(10);
  });

  it("finds an article pushed from a file without id by its source tag", async () => {
    const en = await articleFile("en", "");

    const { plans } = await plan(
      fakeClient([pushedFrom(en, chatwootArticle())]),
      [en],
    );

    expect(plans[0]).toMatchObject({ state: "in sync", action: "unchanged" });
  });

  it("does not remove a link set in Chatwoot of a translation without original in its folder", async () => {
    const de = await articleFile("de", "id: 11");
    const linked = chatwootArticle({
      id: 11,
      locale: "de",
      associated_article_id: 10,
    });

    const { plans } = await plan(
      fakeClient([pushedFrom(de, linked), chatwootArticle()]),
      [de],
    );

    expect(plans[0].problems).toEqual([
      expect.stringContaining('linked to article 10 "Original" in Chatwoot'),
    ]);
  });

  it("removes the link of a translation moved out of the folder of its original", async () => {
    const de = await articleFile("de", "id: 11");
    const before = join(HELP_CENTER_DIR, "before");
    const linked = chatwootArticle({
      id: 11,
      locale: "de",
      associated_article_id: 10,
    });
    const client = fakeClient([
      pushedFrom(join(before, "de.md"), linked),
      pushedFrom(join(before, "en.md"), chatwootArticle()),
    ]);

    const { plans } = await plan(client, [de]);
    await executePush(client as unknown as ChatwootClient, plans);

    expect(plans[0].problems).toEqual([]);
    expect(client.stored.get(11)?.associated_article_id).toBeNull();
  });

  it("links an existing translation to an original created in the same push", async () => {
    const en = await articleFile("en", "");
    const de = await articleFile("de", "id: 11");
    const client = fakeClient([
      pushedFrom(de, chatwootArticle({ id: 11, locale: "de" })),
    ]);

    const { plans } = await plan(client, [en, de]);
    await executePush(client as unknown as ChatwootClient, plans);

    expect(plans.map((p) => p.action)).toEqual(["create", "update"]);
    expect(client.stored.get(11)?.associated_article_id).toBe(100);
  });

  it("refuses to update an article with unsaved edits in the Chatwoot editor", async () => {
    const en = await articleFile("en", "id: 10", "Edited here");
    const remote = pushedFrom(en, chatwootArticle({ draft_content: "Draft" }));

    const { plans } = await plan(fakeClient([remote]), [en]);

    expect(plans[0].problems).toEqual([
      expect.stringContaining("unsaved edits in the Chatwoot editor"),
    ]);
  });

  it("reports a file it cannot read, and still plans the others", async () => {
    const broken = await articleFile("en", "", "Text", 'title: "A" b', "a");
    const other = await articleFile("en", "", "Text", undefined, "b");

    const { plans } = await plan(fakeClient([]), [broken, other]);

    expect(plans[0].problems).toContain(
      'invalid front matter line: title: "A" b',
    );
    expect(plans[1].problems).toEqual([]);
  });

  it.each([
    ["a commit, which stays reachable", COMMIT, "unchanged"],
    ["a branch, which may be deleted", "feature/x", "update"],
  ])(
    "moves the images of an article in sync to the ref only if they load from %s",
    async (_, remoteRef, action) => {
      const en = await articleFile("en", "id: 10", "![Dialog](dialog.png)");
      const { input } = await articleInput(
        await readArticle(en),
        [CATEGORY],
        remoteRef,
      );
      const remote = pushedFrom(
        en,
        chatwootArticle({ content: input.content }),
      );

      const { plans } = await plan(fakeClient([remote]), [en]);

      expect(plans[0].state).toBe("in sync");
      expect(plans[0].action).toBe(action);
    },
  );

  it("pushes an article again when only a screenshot was retaken", async () => {
    const body = "![Dialog](dialog.png)";
    await writeFile(join(folder, "dialog.png"), "old screenshot");
    const en = await articleFile("en", "id: 10", body);
    const { input } = await articleInput(
      await readArticle(en),
      [CATEGORY],
      COMMIT,
    );
    const remote = pushedFrom(en, chatwootArticle({ content: input.content }));
    await writeFile(join(folder, "dialog.png"), "new screenshot");

    const { plans } = await plan(fakeClient([remote]), [en]);

    expect(plans[0]).toMatchObject({
      state: "local changes",
      action: "update",
    });
  });

  it("refuses to push over edits made in Chatwoot since the last push or pull", async () => {
    const en = await articleFile("en", "id: 10", "Edited here");
    const pushed = pushedFrom(
      en,
      chatwootArticle({ content: "Edited in Chatwoot" }),
      await localHash(await articleFile("en", "id: 10")),
    );
    await articleFile("en", "id: 10", "Edited here");

    const { plans } = await plan(fakeClient([pushed]), [en]);

    expect(plans[0].state).toBe("conflict");
    expect(plans[0].problems).toEqual([
      expect.stringContaining("edited in Chatwoot since the last sync"),
    ]);
  });

  it("does not create an article while one of its language was pushed from a file that is gone", async () => {
    const en = await articleFile("en", "");
    const orphan = chatwootArticle({
      meta: withSyncTags(undefined, {
        source: "renamed-folder/en",
        hash: "abc",
      }),
    });

    const { plans, orphans } = await plan(fakeClient([orphan]), [en]);

    expect(orphans).toEqual([orphan]);
    expect(plans[0].action).toBe("create");
    expect(plans[0].problems).toEqual([
      expect.stringContaining('add "id: 10"'),
    ]);
  });

  it("matches an article to the file with its id before the file it was pushed from", async () => {
    // the folder was renamed, keeping the id, and a new article took the old folder name
    const renamed = await articleFile("en", "id: 10", "Text", undefined, "b");
    const newOne = await articleFile("en", "", "New", undefined, "a");
    const remote = pushedFrom(newOne, chatwootArticle());

    const { plans, orphans } = await plan(fakeClient([remote]), [
      renamed,
      newOne,
    ]);

    expect(orphans).toEqual([]);
    expect(plans.map((p) => [p.action, p.remote?.id, p.problems])).toEqual([
      ["retag", 10, []],
      ["create", undefined, []],
    ]);
  });

  it("only updates the tags of a pulled article that is in sync", async () => {
    const remote = chatwootArticle();
    const en = await articleFile(
      "en",
      `id: 10\nsyncHash: ${remoteSyncHash(remote)}`,
    );
    const client = fakeClient([remote]);

    const { plans } = await plan(client, [en]);
    const {
      pushed: [tagged],
    } = await executePush(client as unknown as ChatwootClient, plans);

    expect(plans[0]).toMatchObject({ state: "in sync", action: "retag" });
    expect({ ...tagged, meta: undefined }).toEqual({
      ...remote,
      meta: undefined,
    });
    expect(syncTags(tagged.meta).source).toBe(articleSource(en));
  });

  it.each([
    ["before the article was pushed from it", undefined, "local changes"],
    ["after the article was pushed from it", true, "remote changes"],
  ])(
    "takes the syncHash of a file into account only %s",
    async (_, pushedSince, state) => {
      // pulled as draft, published from the file, unpublished again in Chatwoot
      const draft = chatwootArticle();
      const pulled = remoteSyncHash(draft);
      const header =
        "title: Original\ncategory: general\nstatus: published\nposition: 10";
      const en = await articleFile(
        "en",
        `id: 10\nsyncHash: ${pulled}`,
        "Text",
        header,
      );
      const remote = pushedSince
        ? pushedFrom(en, draft, await localHash(en))
        : draft;

      const { plans } = await plan(fakeClient([remote]), [en]);

      expect(plans[0].state).toBe(state);
    },
  );

  it("does not create an article whose twin in Chatwoot lost its tags", async () => {
    const en = await articleFile("en", "");
    const untagged = chatwootArticle({ title: "Original" });

    const { plans } = await plan(fakeClient([untagged]), [en]);

    expect(plans[0].action).toBe("create");
    expect(plans[0].problems).toEqual([
      expect.stringContaining(
        'same title and no file: if it is this article, add "id: 10"',
      ),
    ]);
  });

  it("pushes the other articles when one fails, and does not overwrite an edit saved during the push", async () => {
    const edited = await articleFile(
      "en",
      "id: 10",
      "Edited here",
      undefined,
      "a",
    );
    const broken = await articleFile(
      "en",
      "",
      "Text",
      "title: Broken\ncategory: general",
      "b",
    );
    const added = await articleFile(
      "en",
      "",
      "Text",
      "title: New\ncategory: general",
      "c",
    );
    const remote = pushedFrom(edited, chatwootArticle());
    const savedMeanwhile = {
      ...remote,
      content: "Edited in Chatwoot meanwhile",
    };
    const client = fakeClient([savedMeanwhile], [remote]);
    const create = client.createArticle;
    client.createArticle = async (input: ArticleInput) => {
      if (input.title === "Broken") throw new Error("422 invalid");
      return create(input);
    };

    const { plans } = await plan(client, [edited, broken, added]);
    const { pushed, failed } = await executePush(
      client as unknown as ChatwootClient,
      plans,
    );

    expect(pushed.map((a) => a.title)).toEqual(["New"]);
    expect(failed).toEqual([
      expect.stringContaining("edited in Chatwoot during this push"),
      expect.stringContaining("422 invalid"),
    ]);
    expect(client.stored.get(10)?.content).toBe("Edited in Chatwoot meanwhile");
  });

  it("holds back a translation whose original is not pushed for a problem", async () => {
    const en = await articleFile("en", "id: 10");
    const de = await articleFile("de", "");

    // article 10 was deleted in Chatwoot
    const { plans } = await plan(fakeClient([]), [en, de]);

    expect(plans[1].problems).toEqual([
      expect.stringContaining("en.md of this folder, which it is linked to"),
    ]);
  });

  it("creates an original with its translation linked, both tagged as Chatwoot stored them", async () => {
    const header = "title: Original\ncategory: general";
    const en = await articleFile("en", "", "Text", header);
    const de = await articleFile("de", "", "Text", header);
    const client = fakeClient([]);

    const { plans } = await plan(client, [en, de]);
    await executePush(client as unknown as ChatwootClient, plans);

    const [created, translation] = [...client.stored.values()];
    expect(translation.associated_article_id).toBe(created.id);
    for (const [article, path] of [
      [created, en],
      [translation, de],
    ] as const) {
      // Chatwoot assigned a position, which the tag includes
      expect(syncTags(article.meta)).toEqual({
        source: articleSource(path),
        hash: remoteSyncHash(article),
        pushId: expect.any(String),
      });
    }
    // the next push finds both by their tags, with nothing to do
    const next = await plan(fakeClient([...client.stored.values()]), [en, de]);
    expect(next.plans.map((p) => p.action)).toEqual(["unchanged", "unchanged"]);
  });

  it.each([
    // a file of another article is never overwritten, not even with --force
    ["id: 99", true, "holds article 99, not 10"],
    // unpushed changes and missing links only with --force
    ["", false, "is not linked to article 10 in Chatwoot (no id)"],
    ["", true, undefined],
  ])(
    "pull keeps a file with %j (force: %s): %s",
    async (frontMatter, force, reason) => {
      const path = await articleFile("en", frontMatter);

      const keep = await reasonToKeep(
        await readArticle(path),
        chatwootArticle({ content: "Edited in Chatwoot" }),
        async () => [CATEGORY],
        force,
      );

      expect(keep === "unchanged" ? keep : keep?.reason).toBe(reason);
    },
  );

  it.each([
    ["the last pull (front matter)", true],
    ["the last push (tag in Chatwoot)", false],
  ])(
    "pull takes edits made in Chatwoot since %s, but keeps a file changed on both sides",
    async (_, pulled) => {
      const hash = await localHash(await articleFile("en", "id: 10"));
      const edited = chatwootArticle({ content: "Edited in Chatwoot" });
      const keep = async (body: string) => {
        const path = await articleFile(
          "en",
          pulled ? `id: 10\nsyncHash: ${hash}` : "",
          body,
        );
        const remote = pulled ? edited : pushedFrom(path, edited, hash);
        return reasonToKeep(await readArticle(path), remote, async () => [
          CATEGORY,
        ]);
      };

      expect(await keep("Text")).toBeUndefined();
      expect(await keep("Edited here")).toMatchObject({ forceable: true });
    },
  );
});
