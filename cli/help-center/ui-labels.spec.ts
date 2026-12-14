import { describe, expect, it } from "vitest";

import { findTranslations, searchLabels } from "./ui-labels";

describe("UI label lookup", () => {
  const source = {
    a: " View change log ",
    b: "Record",
    c: "{$INTERPOLATION} Record",
    d: "Record",
    e: "Created by {$PH}",
  };
  const translated = {
    a: "Änderungsprotokoll anzeigen",
    b: "Datensatz",
    c: "{$INTERPOLATION} Datensatz",
    d: "Aufzeichnung",
    e: "Erstellt von {$PH}",
  };

  it.each([
    ["View change log", ["Änderungsprotokoll anzeigen"]],
    // placeholders and whitespace are ignored, so a text matches several messages
    ["Record", ["Datensatz", "Aufzeichnung"]],
    ["Created by", ["Erstellt von"]],
    ["Unknown text", []],
  ])("translates %s", (label, expected) => {
    expect(findTranslations(label, source, translated)).toEqual(expected);
  });

  it("lists matching labels without translation when the language has none", () => {
    expect(searchLabels("change", source, undefined)).toEqual([
      { label: "View change log" },
    ]);
  });
});
