import { describe, expect, it } from "vitest";

import {
  imageRefs,
  savedSyncHash,
  syncHash,
  syncState,
  syncTags,
  withSyncTags,
} from "./sync";
import { folderNameFromTitle } from "./pull";

describe("help center sync", () => {
  it.each([
    ["Adding dropdown options ", "adding-dropdown-options"],
    ["Änderungsverlauf von Datensätzen", "anderungsverlauf-von-datensatzen"],
    ['"Public Forms" & Reports (.csv)', "public-forms-reports-csv"],
    ["???", "article"],
  ])("names the folder of %j", (title, folder) => {
    expect(folderNameFromTitle(title)).toBe(folder);
  });

  it("ignores differences that do not change the article", () => {
    const fields = { title: "T", content: "C", status: "draft", categoryId: 1 };

    expect(syncHash({ ...fields, description: null })).toBe(
      syncHash({ ...fields, description: "" }),
    );
    expect(syncHash({ ...fields, content: "\nC\n" })).toBe(syncHash(fields));
    expect(syncHash({ ...fields, status: "published" })).not.toBe(
      syncHash(fields),
    );
  });

  it("replaces its own tags in an article's meta, keeping the other fields and tags", () => {
    const meta = withSyncTags(
      { title: "SEO", tags: ["faq", "src:old/en", "sync:old", "pulled:old"] },
      { source: "new/en", hash: "abc" },
    );

    expect(meta).toEqual({
      title: "SEO",
      tags: ["faq", "src:new/en", "sync:abc"],
    });
    expect(syncTags(meta)).toEqual({ source: "new/en", hash: "abc" });
  });

  it("finds the git refs of this repository's images only", () => {
    const content = [
      "![](https://raw.githubusercontent.com/Aam-Digital/ndb-core/feature/x/doc/help-center/a/b.png)",
      "![](https://raw.githubusercontent.com/Aam-Digital/ndb-core/abc123/doc/help-center/a/c.png)",
      "![](https://raw.githubusercontent.com/Aam-Digital/ndb-core/abc123/doc/help-center/a/d.png)",
      "![](https://example.com/master/doc/help-center/a/e.png)",
    ].join("\n");

    expect([...imageRefs(content)]).toEqual(["feature/x", "abc123"]);
  });

  it("treats loading the images from another branch as no edit", () => {
    const image = (ref: string) =>
      `![](https://raw.githubusercontent.com/Aam-Digital/ndb-core/${ref}/doc/help-center/a/b.png)`;

    expect(syncHash({ title: "T", content: image("feature/x") })).toBe(
      syncHash({ title: "T", content: image("master") }),
    );
  });

  it.each([
    // saved: the fingerprint of the last sync
    [{ saved: undefined, local: "A" }, "new"],
    [{ id: 1, saved: "A", local: "A" }, "deleted"],
    [{ id: 1, saved: "A", local: "B", remote: "B" }, "in sync"],
    [{ id: 1, saved: "A", local: "B", remote: "A" }, "local changes"],
    [{ id: 1, saved: "A", local: "A", remote: "B" }, "remote changes"],
    [{ id: 1, saved: "A", local: "B", remote: "C" }, "conflict"],
    [{ id: 1, saved: undefined, local: "B", remote: "C" }, "conflict"],
  ])("compares %j as %s", (hashes, state) => {
    expect(syncState(hashes)).toBe(state);
  });

  it.each([
    // pushed A, edited to B in Chatwoot and pulled, then C here and A again in Chatwoot
    ["A", { syncHash: "B", pushHash: "A" }, "C", "A", "conflict"],
    ["A", { syncHash: "B", pushHash: "A" }, "C", "B", "local changes"],
    // pulled A, pushed B, A again in Chatwoot and pulled, then B again here
    ["B", { syncHash: "A", pushHash: "B" }, "B", "A", "local changes"],
    // pulled A, pushed B, A again in Chatwoot without a pull since
    ["B", { syncHash: "A" }, "B", "A", "remote changes"],
  ])(
    "compares against the newer of the last push (%s) and pull (%j): here %s, in Chatwoot %s",
    (pushed, frontMatter, local, remote, state) => {
      const saved = savedSyncHash({ hash: pushed }, frontMatter);

      expect(syncState({ id: 1, saved, local, remote })).toBe(state);
    },
  );
});
