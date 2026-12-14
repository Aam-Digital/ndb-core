import { describe, expect, it } from "vitest";

import {
  appLabels,
  articleLocale,
  collectConfigLabels,
  findTranslations,
  searchLabels,
} from "./ui-labels";

describe("UI label lookup", () => {
  const source = {
    a: " View change log ",
    b: "Record",
    c: "{$INTERPOLATION} Record",
    d: "Record",
    e: "Created by {$PH}",
    f: "Created {$DATE} by {$PH}",
    g: "Untranslated",
    h: "{$PH} Untranslated",
  };
  const translated = {
    a: "Änderungsprotokoll anzeigen",
    b: "Datensatz",
    c: "{$INTERPOLATION} Datensatz",
    d: "Aufzeichnung",
    e: "Erstellt von {$PH}",
    f: "Erstellt am {$DATE} von {$PH}",
    h: "{$PH} Unübersetzt",
  };

  it.each([
    ["View change log", ["Änderungsprotokoll anzeigen"]],
    // only the messages with exactly this text, not "{$INTERPOLATION} Record"
    ["Record", ["Datensatz", "Aufzeichnung"]],
    // a placeholder at the end is left out, one inside does not match
    ["Created by", ["Erstellt von"]],
    ["Created", []],
    ["Unknown text", []],
    // the app shows the English text, even if a message with a placeholder is translated
    ["Untranslated", ["Untranslated"]],
  ])("translates %s", (label, expected) => {
    expect(findTranslations(label, source, translated)).toEqual(expected);
  });

  it("lists matching labels once, those starting with the text first", () => {
    const labels = [
      ...appLabels(source, translated),
      { label: "Created by", translation: "Erstellt von", origin: "app" },
    ];

    // the duplicate of "Created by {$PH}" is listed once
    expect(searchLabels("created", labels).map((l) => l.translation)).toEqual([
      "Erstellt von",
      "Erstellt am von",
    ]);
    expect(searchLabels("record", labels)).toEqual([
      { label: "Record", translation: "Datensatz", origin: "app" },
      { label: "Record", translation: "Aufzeichnung", origin: "app" },
    ]);
  });

  it.each([
    ["en-US", "en"],
    ["DE", "de"],
    ["pt_BR", "pt_BR"],
  ])("takes %s as the locale %s", (input, locale) => {
    expect(articleLocale(input)).toBe(locale);
  });

  it("collects the texts of a base config with what the app shows in a language", () => {
    const config = {
      "view:child": {
        title: { "en-US": "Children", de: "Schüler:innen" },
        columns: [
          { label: { "en-US": " Date of\n birth", de: "Geburtsdatum" } },
          // shown in English: a plain text, or no translation into this language
          { label: "Phone" },
          { label: { "en-US": "Only in English", fr: "Seulement" } },
        ],
        // not a text property
        id: { "en-US": "Not a label", de: "Kein Label" },
      },
    };

    expect(
      collectConfigLabels(config, "de", "education").map((l) => [
        l.label,
        l.translation,
      ]),
    ).toEqual([
      ["Children", "Schüler:innen"],
      ["Date of birth", "Geburtsdatum"],
      ["Phone", undefined],
      ["Only in English", undefined],
    ]);
  });
});
