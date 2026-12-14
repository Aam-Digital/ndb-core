import { describe, expect, it } from "vitest";

import {
  findUnsupportedImages,
  githubRawBaseUrl,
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

  it("keeps the body unchanged when writing back the Chatwoot id", () => {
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
    expect(() => parseArticle("en.md", "---\ncategory: x\n---\n")).toThrow(
      'needs "title"',
    );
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

  it("reports images it cannot resolve", () => {
    const { body } = resolveImages(
      '![ok](a.png) ![](<b c.png>) ![ref][1] <img src="d.png">',
      base,
    );

    expect(findUnsupportedImages(body)).toEqual([
      "![](<b c.png>)",
      "![ref][1]",
      '<img src="d.png">',
    ]);
  });
});
