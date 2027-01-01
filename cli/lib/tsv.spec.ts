import { describe, expect, it } from "vitest";
import { formatTsv } from "./tsv.js";

describe("formatTsv", () => {
  it("separates cells by tabs and rows by line breaks, and keeps tabs and line breaks inside a cell from breaking the columns", () => {
    expect(
      formatTsv([
        ["a", "b\tc"],
        ["d\ne", "f"],
      ]),
    ).toBe("a\tb c\nd e\tf\n");
  });
});
