import { describe, expect, it, vi } from "vitest";

import {
  findUnsupportedImages,
  githubRawBaseUrl,
  localizeImages,
  parseArticle,
  resolveImages,
  serializeArticle,
} from "./article-file";

describe("article file", () => {
  const text = `---
title: "Viewing changes: the Change Log"
category: general
status: draft
---
Intro text.
`;

  it("reads the locale from the file name and keeps colons in quoted values", () => {
    const article = parseArticle("doc/help-center/change-log/de.md", text);

    expect(article.locale).toBe("de");
    expect(article.frontMatter.title).toBe("Viewing changes: the Change Log");
    expect(article.body).toBe("Intro text.\n");
  });

  it("reads back the front matter and body that pull writes", () => {
    const article = parseArticle("en.md", text);
    article.frontMatter.id = 123;

    const reparsed = parseArticle("en.md", serializeArticle(article));

    expect(reparsed.frontMatter.id).toBe(123);
    expect(reparsed.body).toBe(article.body);
  });

  it.each([
    "Viewing changes: the Change Log",
    '"Quoted" title',
    "# not a comment",
    "- not a list",
    "trailing space ",
    "two\nlines",
  ])("reads back the written value %j unchanged", (title) => {
    const article = parseArticle("en.md", text);
    article.frontMatter.title = title;

    expect(
      parseArticle("en.md", serializeArticle(article)).frontMatter.title,
    ).toBe(title);
  });

  it("reads a file without category, which only a push requires", () => {
    expect(
      parseArticle("en.md", "---\ntitle: X\n---\nBody").frontMatter.category,
    ).toBeUndefined();
  });

  it.each([
    ['---\ntitle: "Public Forms" for external users\n---\n', "invalid front"],
    ["---\ntitle: X\nid: abc\n---\n", '"id" has to be the number'],
    ["---\ncategory: x\n---\n", 'needs "title"'],
    ["Only text", "missing front matter"],
  ])("reports what is wrong with the file %j", (content, problem) => {
    expect(parseArticle("en.md", content).problems[0]).toContain(problem);
  });
});

describe("resolveImages", () => {
  const base = githubRawBaseUrl("doc/help-center/change-log/en.md", "master");

  it.each([
    [
      "![Menu](menu.png)",
      "![Menu](https://raw.githubusercontent.com/Aam-Digital/ndb-core/master/doc/help-center/change-log/menu.png)",
    ],
    [
      '![Dialog](img/dialog.png "Title")',
      '![Dialog](https://raw.githubusercontent.com/Aam-Digital/ndb-core/master/doc/help-center/change-log/img/dialog.png "Title")',
    ],
    [
      "![Logo](https://example.com/logo.png)",
      "![Logo](https://example.com/logo.png)",
    ],
    ["[a link](other.md)", "[a link](other.md)"],
  ])("resolves %s", (markdown, expected) => {
    expect(resolveImages(markdown, base).body).toBe(expected);
  });

  it.each([
    ["screen%20one.png?cw_image_width=300px", "screen one.png"],
    ["100%.png", "100%.png"],
  ])("finds the file of the image path %s", (path, file) => {
    expect(resolveImages(`![](${path})`, base).images[0].file).toBe(file);
  });

  it("reports images it cannot resolve", () => {
    const { body } = resolveImages(
      '![ok](a.png) ![](<b c.png>) ![ref][1] <img src="d.png">\n' +
        "![Dialog [Admin]](dialog.png), see [this](https://example.com)\n" +
        "![Also [ok]](https://example.com/e.png)",
      base,
    );

    expect(findUnsupportedImages(body)).toEqual([
      "![](<b c.png>)",
      "![ref][1]",
      "![Dialog [Admin]](dialog.png)",
      '<img src="d.png">',
    ]);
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
