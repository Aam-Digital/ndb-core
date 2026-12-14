import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { readArticle } from "./article-file";
import type {
  ChatwootArticle,
  ChatwootCategory,
  ChatwootClient,
} from "./chatwoot-client";
import { HELP_CENTER_DIR } from "./paths";
import { reasonToKeep } from "./pull";
import { articleInput, holdBackTranslations, planPush } from "./push";
import { syncHash } from "./sync";

const CATEGORY: ChatwootCategory = {
  id: 1,
  slug: "general",
  name: "General",
  locale: "en",
};

function chatwootArticle(
  overrides: Partial<ChatwootArticle> = {},
): ChatwootArticle {
  return {
    id: 10,
    slug: "10-original",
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

/** a client that knows these articles, `listed` of them in the paged list */
function fakeClient(articles: ChatwootArticle[], listed = articles) {
  return {
    listArticles: async () => listed,
    getArticle: async (id: number) => articles.find((a) => a.id === id),
    getCategories: async () => [CATEGORY],
  } as unknown as ChatwootClient;
}

describe("help center sync between files and Chatwoot", () => {
  let folder: string;

  beforeEach(async () => {
    // in doc/help-center, as image URLs depend on that ("_": not an article folder)
    folder = await mkdtemp(join(HELP_CENTER_DIR, "_spec-"));
  });
  afterEach(() => rm(folder, { recursive: true }));

  async function articleFile(
    locale: string,
    frontMatter: string,
    body = "Text",
  ): Promise<string> {
    const path = join(folder, `${locale}.md`);
    await writeFile(
      path,
      `---\ntitle: Original\ncategory: general\nstatus: draft\nposition: 10\n${frontMatter}\n---\n${body}\n`,
    );
    return path;
  }

  /** the fingerprint of an unedited file, as the last sync saved it */
  async function savedHash(path: string): Promise<string> {
    const { input } = await articleInput(
      await readArticle(path),
      [CATEGORY],
      "master",
    );
    return syncHash({ ...input, categoryId: input.category_id });
  }

  async function plan(client: ChatwootClient, files: string[]) {
    return planPush(client, files, { ref: "master", checkImages: false });
  }

  it("refuses to push a translation that was copied with the id of the original", async () => {
    const en = await articleFile("en", "id: 10");
    const de = await articleFile("de", "id: 10");

    const [, dePlan] = await plan(fakeClient([chatwootArticle()]), [en, de]);

    expect(dePlan.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('belongs to the "en" article'),
        "another file has the same id 10",
      ]),
    );
  });

  it("links a translation to its original, even with no other change", async () => {
    const en = await articleFile("en", "id: 10");
    const de = await articleFile("de", "id: 11");
    const remoteDe = chatwootArticle({ id: 11, locale: "de" });

    const [, dePlan] = await plan(fakeClient([chatwootArticle(), remoteDe]), [
      en,
      de,
    ]);

    expect(dePlan.action).toBe("update");
    expect(dePlan.input.associated_article_id).toBe(10);
  });

  it("does not take an article left out of the paged list for deleted", async () => {
    const en = await articleFile("en", "id: 10");

    const [enPlan] = await plan(fakeClient([chatwootArticle()], []), [en]);

    expect(enPlan.state).not.toBe("deleted");
    expect(enPlan.problems).toEqual([]);
  });

  it.each([
    [
      "a commit, which stays reachable",
      "0123456789abcdef0123456789abcdef01234567",
      "unchanged",
    ],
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
      const remote = chatwootArticle({ content: input.content });

      const [enPlan] = await plan(fakeClient([remote]), [en]);

      expect(enPlan.state).toBe("in sync");
      expect(enPlan.action).toBe(action);
    },
  );

  it("pushes an article again when only a screenshot was retaken", async () => {
    const body = "![Dialog](dialog.png)";
    const commit = "0123456789abcdef0123456789abcdef01234567";
    await writeFile(join(folder, "dialog.png"), "old screenshot");
    const en = await articleFile("en", "id: 10", body);
    const { input } = await articleInput(
      await readArticle(en),
      [CATEGORY],
      commit,
    );
    await articleFile("en", `id: 10\nsyncHash: ${await savedHash(en)}`, body);
    await writeFile(join(folder, "dialog.png"), "new screenshot");

    const [enPlan] = await plan(
      fakeClient([chatwootArticle({ content: input.content })]),
      [en],
    );

    expect(enPlan.state).toBe("local changes");
    expect(enPlan.action).toBe("update");
  });

  it("holds back a translation whose original is not pushed for a problem", async () => {
    const en = await articleFile("en", "id: 10");
    const de = await articleFile("de", "");

    // article 10 was deleted in Chatwoot
    const plans = await plan(fakeClient([]), [en, de]);
    holdBackTranslations(plans);

    expect(plans[1].problems).toEqual(["en.md of this folder is not pushed"]);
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

  it("pull takes edits made in Chatwoot, but keeps a file changed on both sides", async () => {
    const synced = await articleFile("en", "id: 10");
    const hash = await savedHash(synced);
    const remote = chatwootArticle({ content: "Edited in Chatwoot" });
    const keep = async (body: string) => {
      const path = await articleFile("en", `id: 10\nsyncHash: ${hash}`, body);
      return reasonToKeep(await readArticle(path), remote, async () => [
        CATEGORY,
      ]);
    };

    expect(await keep("Text")).toBeUndefined();
    expect(await keep("Edited here")).toMatchObject({ forceable: true });
  });
});
