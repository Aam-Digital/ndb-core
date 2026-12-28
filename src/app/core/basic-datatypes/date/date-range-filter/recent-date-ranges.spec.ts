import { loadRecentDateRanges, rememberDateRange } from "./recent-date-ranges";
import { describe, expect, it } from "vitest";

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe("recent date ranges", () => {
  const account = "demo-admin";
  const firstRange = ["2026-12-05", "2026-12-15"];

  it("persists completed ranges and returns them on another read", () => {
    const storage = createStorage();
    expect(loadRecentDateRanges(storage, account)).toEqual([]);
    rememberDateRange(storage, account, firstRange);
    expect(loadRecentDateRanges(storage, account)).toEqual([
      { start: firstRange[0], end: firstRange[1] },
    ]);
  });

  it("deduplicates, promotes reused ranges and limits the history to five", () => {
    const storage = createStorage();
    for (let day = 1; day <= 6; day++) {
      rememberDateRange(storage, account, [`2026-12-0${day}`, "2026-12-15"]);
    }
    expect(
      loadRecentDateRanges(storage, account).map(({ start }) => start),
    ).toEqual([
      "2026-12-06",
      "2026-12-05",
      "2026-12-04",
      "2026-12-03",
      "2026-12-02",
    ]);
    rememberDateRange(storage, account, ["2026-12-03", "2026-12-15"]);
    expect(
      loadRecentDateRanges(storage, account).map(({ start }) => start),
    ).toEqual([
      "2026-12-03",
      "2026-12-06",
      "2026-12-05",
      "2026-12-04",
      "2026-12-02",
    ]);
  });

  it("isolates accounts, and does not persist anonymous ranges", () => {
    const storage = createStorage();
    rememberDateRange(storage, account, firstRange);
    rememberDateRange(storage, "second-account", ["2026-11-01", "2026-11-30"]);
    rememberDateRange(storage, undefined, firstRange);
    expect(loadRecentDateRanges(storage, account)).toEqual([
      { start: firstRange[0], end: firstRange[1] },
    ]);
    expect(loadRecentDateRanges(storage, "second-account")).toEqual([
      { start: "2026-11-01", end: "2026-11-30" },
    ]);
    expect(loadRecentDateRanges(storage, undefined)).toEqual([]);
    expect(storage.getItem("recent-date-ranges:account:undefined")).toBeNull();
  });

  it("ignores incomplete, reversed, non-calendar and preset values", () => {
    const storage = createStorage();
    for (const values of [
      [],
      ["0"],
      ["2026-12-05", ""],
      ["2026-12-15", "2026-12-05"],
      ["2026-02-30", "2026-03-01"],
      ["2026-13-01", "2026-13-10"],
    ]) {
      rememberDateRange(storage, account, values);
    }
    expect(loadRecentDateRanges(storage, account)).toEqual([]);
    rememberDateRange(storage, account, ["2024-02-29", "2024-02-29"]);
    expect(loadRecentDateRanges(storage, account)).toEqual([
      { start: "2024-02-29", end: "2024-02-29" },
    ]);
  });

  it("handles corrupted storage and removes invalid or duplicate stored entries", () => {
    const storage = createStorage();
    const key = "recent-date-ranges:account:" + account;
    storage.setItem(key, "broken JSON");
    expect(loadRecentDateRanges(storage, account)).toEqual([]);
    rememberDateRange(storage, account, firstRange);
    const validRange = { start: firstRange[0], end: firstRange[1] };
    storage.setItem(
      key,
      JSON.stringify([
        null,
        { start: "invalid", end: "2026-12-15" },
        validRange,
        validRange,
      ]),
    );
    expect(loadRecentDateRanges(storage, account)).toEqual([validRange]);
  });

  it("does not throw if browser storage cannot be read or written", () => {
    const inaccessibleStorage = {
      getItem: () => {
        throw new Error("blocked storage");
      },
      setItem: () => {
        throw new Error("blocked storage");
      },
    };
    expect(loadRecentDateRanges(inaccessibleStorage, account)).toEqual([]);
    expect(() =>
      rememberDateRange(inaccessibleStorage, account, firstRange),
    ).not.toThrow();
  });
});
