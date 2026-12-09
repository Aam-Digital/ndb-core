// Run with: node --test "build/*.test.mjs"
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  validateTranslation,
  validateTranslations,
} from "./validate-translations.mjs";

const PLURAL_SOURCE =
  "{VAR_PLURAL, plural, =1 {1 entry} other {{$INTERPOLATION} entries}}";

describe("validateTranslation", () => {
  const valid = [
    ["a plain text", "Hello", "Hallo"],
    [
      "placeholders in a different order",
      "{$START} of {$END}",
      "{$END} : {$START}",
    ],
    [
      "plural categories and exact values",
      PLURAL_SOURCE,
      "{VAR_PLURAL, plural, =0 {keine} one {1 Eintrag} few {{$INTERPOLATION} x} other {{$INTERPOLATION} Einträge}}",
    ],
    [
      "a nested ICU expression",
      "{VAR_SELECT, select, a {{VAR_PLURAL, plural, other {{$INTERPOLATION}}}} other {-}}",
      "{VAR_SELECT, select, a {{VAR_PLURAL, plural, one {x} other {{$INTERPOLATION}}}} other {-}}",
    ],
    ["an id that is not in the source", undefined, "{$ANY}"],
    [
      "a source with a literal brace, same placeholders",
      "use { for {$X}",
      "{ für {$X}",
    ],
  ];
  for (const [name, source, translation] of valid) {
    it(`accepts ${name}`, () => {
      assert.equal(validateTranslation(translation, source), undefined);
    });
  }

  const invalid = [
    [
      "translated plural categories",
      PLURAL_SOURCE,
      "{VAR_PLURAL, plural, =1 {1 entrada} otras {{$INTERPOLATION} entradas}}",
      /invalid plural category "otras"/,
    ],
    [
      "words between plural cases",
      "{VAR_PLURAL, plural, one {participant} other {participants}}",
      "{VAR_PLURAL, plural, one {participante} y other {participantes}}",
      /"y" is not followed by/,
    ],
    [
      "a translated ICU type",
      PLURAL_SOURCE,
      "{VAR_PLURAL, Plural, =1 {1 Eintrag} other {{$INTERPOLATION} Einträge}}",
      /invalid ICU type "Plural"/,
    ],
    [
      "a translated comma in the ICU header",
      PLURAL_SOURCE,
      "{VAR_PLURAL، plural، =1 {مدخل واحد} other {{$INTERPOLATION} مدخلات}}",
      /neither a placeholder nor an ICU expression/,
    ],
    [
      "a missing closing brace",
      PLURAL_SOURCE,
      "{VAR_PLURAL, plural, =1 {1 Eintrag} other {{$INTERPOLATION} Einträge}",
      /unbalanced braces/,
    ],
    ["an extra closing brace", "Hello", "Hallo}", /unbalanced braces/],
    [
      "a missing placeholder",
      "{$COUNT} records",
      "Datensätze",
      /missing placeholder \{\$COUNT\}/,
    ],
    [
      "a renamed placeholder",
      "{$COUNT} records",
      "{$ANZAHL} Datensätze",
      /missing placeholder \{\$COUNT\}/,
    ],
    [
      "a translated ICU variable",
      PLURAL_SOURCE,
      "{VAR_PLURALES, plural, other {{$INTERPOLATION}}}",
      /ICU expressions differ/,
    ],
    [
      "a translated select case",
      "{VAR_SELECT, select, male {he} other {they}}",
      "{VAR_SELECT, select, masculino {él} other {ellos}}",
      /select case "masculino"/,
    ],
    [
      "an unknown placeholder for a source with a literal brace",
      "use { for {$X}",
      "{ für {$Y}",
      /missing placeholder \{\$X\}/,
    ],
    ["a value that is not a text", "Hello", { nested: "Hallo" }, /not a text/],
  ];
  for (const [name, source, translation, reason] of invalid) {
    it(`rejects ${name}`, () => {
      assert.match(validateTranslation(translation, source) ?? "", reason);
    });
  }
});

describe("validateTranslations", () => {
  it("removes only the invalid translations", () => {
    const sources = {
      ok: PLURAL_SOURCE,
      bad: PLURAL_SOURCE,
      plain: "Save",
    };
    const translations = {
      ok: "{VAR_PLURAL, plural, =1 {Ocultar 1} other {Ocultar {$INTERPOLATION}}}",
      bad: "{VAR_PLURAL, plural, =1 {1 entrada} otras {{$INTERPOLATION} entradas}}",
      plain: "Guardar",
    };

    const { valid, removed } = validateTranslations(translations, sources);

    assert.deepEqual(Object.keys(valid), ["ok", "plain"]);
    assert.deepEqual(
      removed.map(({ id }) => id),
      ["bad"],
    );
  });
});
