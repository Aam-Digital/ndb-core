import { describe, expect, it } from "vitest";

import { findTranslations, searchLabels } from "./ui-labels";

describe("UI label lookup", () => {
  const source = {
    a: " View change log ",
    b: "Record",
    c: "{$INTERPOLATION} Record",
    d: "Record",
    e: "Created by {$PH}",
    f: "Created {$DATE} by {$PH}",
  };
  const translated = {
    a: "Änderungsprotokoll anzeigen",
    b: "Datensatz",
    c: "{$INTERPOLATION} Datensatz",
    d: "Aufzeichnung",
    e: "Erstellt von {$PH}",
    f: "Erstellt am {$DATE} von {$PH}",
  };

  it.each([
    ["View change log", ["Änderungsprotokoll anzeigen"]],
    // only the messages with exactly this text, not "{$INTERPOLATION} Record"
    ["Record", ["Datensatz", "Aufzeichnung"]],
    // a placeholder at the end is left out, one inside does not match
    ["Created by", ["Erstellt von"]],
    ["Created", []],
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
