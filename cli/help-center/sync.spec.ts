import { describe, expect, it, vi } from "vitest";

import { folderNameFromSlug, localizeImages, syncHash } from "./sync";

describe("help center sync", () => {
  it.each([
    ["1741946553-archiving-a-record", "archiving-a-record"],
    [
      "1797263648-viewing-the-change-history-of-records-change-log-2dae9faf",
      "viewing-the-change-history-of-records-change-log",
    ],
    ["1726341005-integration-with-tola_data", "integration-with-tola-data"],
  ])("names the folder of %s", (slug, folder) => {
    expect(folderNameFromSlug(slug)).toBe(folder);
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

  it("makes images relative: own ones of this folder directly, others by downloading them once", async () => {
    const own =
      "https://raw.githubusercontent.com/Aam-Digital/ndb-core/feature/x/doc/help-center/change-log/dialog.de.png";
    const otherFolder =
      "https://raw.githubusercontent.com/Aam-Digital/ndb-core/master/doc/help-center/other/a.png";
    const hosted =
      "https://app.chatwoot.com/rails/active_storage/blobs/redirect/abc/image.png";
    const content = [
      `![Dialog](${own})`,
      `![](${hosted}?cw_image_width=300px "Title")`,
      `![again](${hosted}?cw_image_width=300px)`,
      `![Other](${otherFolder})`,
    ].join("\n");
    const download = vi.fn().mockResolvedValue("image-1.png");

    const result = await localizeImages(content, "change-log", download);

    expect(result).toBe(
      [
        "![Dialog](dialog.de.png)",
        '![](image-1.png?cw_image_width=300px "Title")',
        "![again](image-1.png?cw_image_width=300px)",
        `![Other](${otherFolder})`,
      ].join("\n"),
    );
    expect(download).toHaveBeenCalledExactlyOnceWith(hosted);
  });
});
