import { describe, expect, it, vi } from "vitest";

import {
  folderNameFromTitle,
  imageRefs,
  localizeImages,
  syncHash,
  syncState,
  syncTags,
  withSyncTags,
} from "./sync";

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
    // saved: the fingerprints of the last push (tag in Chatwoot) and pull (front matter)
    [{ saved: [], local: "A" }, "new"],
    [{ id: 1, saved: ["A"], local: "A" }, "deleted"],
    [{ id: 1, saved: ["A"], local: "B", remote: "B" }, "in sync"],
    [{ id: 1, saved: ["A", "P"], local: "B", remote: "A" }, "local changes"],
    [{ id: 1, saved: ["A", "P"], local: "B", remote: "P" }, "local changes"],
    [{ id: 1, saved: ["A", "P"], local: "P", remote: "B" }, "remote changes"],
    [{ id: 1, saved: ["A", "P"], local: "B", remote: "C" }, "conflict"],
    [{ id: 1, saved: [undefined], local: "B", remote: "C" }, "conflict"],
  ])("compares %j as %s", (hashes, state) => {
    expect(syncState(hashes)).toBe(state);
  });

  it("makes images relative: own ones of this folder directly, others by downloading them once", async () => {
    const own =
      "https://raw.githubusercontent.com/Aam-Digital/ndb-core/feature/x/doc/help-center/change-log/dialog.de.png";
    const otherFolder =
      "https://raw.githubusercontent.com/Aam-Digital/ndb-core/master/doc/help-center/other/a.png";
    const hosted =
      "https://app.chatwoot.com/rails/active_storage/blobs/redirect/abc/image.png";
    const content = [
      `![Dialog](${own}?v=1a2b3c4d)`,
      `![In a subfolder](${own.replace("change-log/", "change-log/img/")})`,
      `![](${hosted}?cw_image_width=300px "Title")`,
      `![again](${hosted}?cw_image_width=300px)`,
      `![Other](${otherFolder})`,
    ].join("\n");
    const download = vi.fn().mockResolvedValue("image-1.png");

    const result = await localizeImages(content, "change-log", download);

    expect(result).toBe(
      [
        "![Dialog](dialog.de.png)",
        "![In a subfolder](img/dialog.de.png)",
        '![](image-1.png?cw_image_width=300px "Title")',
        "![again](image-1.png?cw_image_width=300px)",
        `![Other](${otherFolder})`,
      ].join("\n"),
    );
    expect(download).toHaveBeenCalledExactlyOnceWith(hosted);
  });
});
