/**
 * Validates translation files exported from POEditor before they are published
 * (see .github/workflows/i18n-publish-translations.yml).
 *
 * Every translation is checked against the source (English) message of the same id:
 * - ICU expressions must be valid: balanced braces, type `plural` or `select`, plural cases `zero|one|two|few|many|other|=N`,
 *   select cases that exist in the source, the same ICU variables as the source
 * - placeholders (`{$NAME}`) must be the same set as in the source
 *
 * Invalid translations are removed from the file (the app then shows the English text for them)
 * and reported as GitHub Actions warnings and in the job summary.
 * A single bad translation must not block publishing all others, so defects do not fail the run.
 *
 * Usage: node build/validate-translations.mjs <source.json> <messages.xx.json>...
 * All files are flat `{ "<message id>": "<text>" }` maps.
 * Tests: node --test "build/*.test.mjs"
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

const PLURAL_CATEGORIES = new Set([
  "zero",
  "one",
  "two",
  "few",
  "many",
  "other",
]);
// the only ICU types Angular supports, case-sensitive
const ICU_TYPES = new Set(["plural", "select"]);

class InvalidMessageError extends Error {}

/**
 * Parses an Angular runtime translation message into its placeholders and ICU expressions.
 * @param {string} text
 * @returns {{ placeholders: Set<string>, icus: { variable: string, type: string, cases: string[] }[] }}
 * @throws {InvalidMessageError} if the ICU syntax is invalid
 */
export function parseMessage(text) {
  const placeholders = new Set();
  const icus = [];
  let pos = 0;

  const match = (regex) => {
    regex.lastIndex = pos;
    const result = regex.exec(text);
    if (result) {
      pos += result[0].length;
    }
    return result;
  };

  const parseText = (insideIcuCase) => {
    while (pos < text.length) {
      if (text[pos] === "}") {
        if (insideIcuCase) {
          return;
        }
        throw new InvalidMessageError('unbalanced braces: "}" without "{"');
      }
      if (text[pos] !== "{") {
        pos++;
        continue;
      }
      const placeholder = match(/\{\$([^{}]*)\}/y);
      if (placeholder) {
        placeholders.add(placeholder[1]);
      } else {
        parseIcu();
      }
    }
    if (insideIcuCase) {
      throw new InvalidMessageError('unbalanced braces: "{" without "}"');
    }
  };

  const parseIcu = () => {
    const header = match(/\{\s*(\w+)\s*,\s*(\w+)\s*,/y);
    if (!header) {
      throw new InvalidMessageError(
        '"{" that starts neither a placeholder nor an ICU expression',
      );
    }
    const [, variable, type] = header;
    if (!ICU_TYPES.has(type)) {
      throw new InvalidMessageError(
        `invalid ICU type "${type}" (allowed: plural, select)`,
      );
    }

    const cases = [];
    while (true) {
      match(/\s*/y);
      if (pos >= text.length) {
        throw new InvalidMessageError('unbalanced braces: "{" without "}"');
      }
      if (text[pos] === "}") {
        pos++;
        break;
      }
      const key = match(/[^\s{}]+/y)?.[0];
      match(/\s*/y);
      if (key === undefined || text[pos] !== "{") {
        throw new InvalidMessageError(
          `invalid ICU syntax: "${key ?? text[pos]}" is not followed by a "{…}" case`,
        );
      }
      if (
        type === "plural" &&
        !PLURAL_CATEGORIES.has(key) &&
        !/^=\d+$/.test(key)
      ) {
        throw new InvalidMessageError(
          `invalid plural category "${key}" (allowed: zero, one, two, few, many, other, =N)`,
        );
      }
      pos++;
      parseText(true);
      pos++;
      cases.push(key);
    }
    icus.push({ variable, type, cases });
  };

  parseText(false);
  return { placeholders, icus };
}

/**
 * @param {unknown} translation
 * @param {string | undefined} source the source message, `undefined` if it is unknown
 * @returns {string | undefined} why the translation is invalid, `undefined` if it is valid
 */
export function validateTranslation(translation, source) {
  if (typeof translation !== "string") {
    return "not a text";
  }

  let sourceMessage;
  try {
    sourceMessage = source === undefined ? undefined : parseMessage(source);
  } catch {
    // an unusual source text (e.g. a literal brace): only the placeholders can be compared
    return comparePlaceholders(
      placeholdersOf(translation),
      placeholdersOf(source),
    );
  }

  let message;
  try {
    message = parseMessage(translation);
  } catch (error) {
    if (error instanceof InvalidMessageError) {
      return error.message;
    }
    throw error;
  }
  if (!sourceMessage) {
    return undefined;
  }

  return (
    comparePlaceholders(message.placeholders, sourceMessage.placeholders) ??
    compareIcus(message.icus, sourceMessage.icus)
  );
}

function placeholdersOf(text) {
  return new Set([...text.matchAll(/\{\$([^{}]*)\}/g)].map((m) => m[1]));
}

function comparePlaceholders(actual, expected) {
  const format = (names) => names.map((name) => `{$${name}}`).join(", ");
  const missing = [...expected].filter((name) => !actual.has(name));
  const unknown = [...actual].filter((name) => !expected.has(name));
  if (missing.length > 0) {
    return `missing placeholder ${format(missing)}`;
  }
  if (unknown.length > 0) {
    return `unknown placeholder ${format(unknown)}`;
  }
  return undefined;
}

function compareIcus(actual, expected) {
  const signature = (icus) =>
    icus
      .map((icu) => `${icu.variable}, ${icu.type}`)
      .sort()
      .join("; ");
  if (signature(actual) !== signature(expected)) {
    return `ICU expressions differ from the source ("${signature(actual)}" instead of "${signature(expected)}")`;
  }

  for (const icu of actual.filter((icu) => icu.type === "select")) {
    const sourceCases = new Set(
      expected
        .filter((e) => e.variable === icu.variable && e.type === "select")
        .flatMap((e) => e.cases),
    );
    const unknownCase = icu.cases.find((key) => !sourceCases.has(key));
    if (unknownCase !== undefined) {
      return `select case "${unknownCase}" does not exist in the source`;
    }
  }
  return undefined;
}

/**
 * @param {Record<string, unknown>} translations
 * @param {Record<string, string>} sources
 * @returns {{ valid: Record<string, unknown>, removed: { id: string, reason: string }[] }}
 */
export function validateTranslations(translations, sources) {
  const valid = {};
  const removed = [];
  for (const [id, translation] of Object.entries(translations)) {
    const source =
      Object.hasOwn(sources, id) && typeof sources[id] === "string"
        ? sources[id]
        : undefined;
    const reason = validateTranslation(translation, source);
    if (reason === undefined) {
      valid[id] = translation;
    } else {
      removed.push({ id, reason });
    }
  }
  return { valid, removed };
}

/** Escapes data for a GitHub Actions workflow command (`::warning::…`). */
function escapeWorkflowCommand(text) {
  return text
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

function escapeTableCell(text, maxLength = 200) {
  const shortened =
    text.length > maxLength ? text.slice(0, maxLength) + "…" : text;
  return shortened.replaceAll("|", "\\|").replaceAll(/\r?\n/g, " ");
}

function main([sourceFile, ...translationFiles]) {
  if (!sourceFile || translationFiles.length === 0) {
    console.error(
      "Usage: node build/validate-translations.mjs <source.json> <messages.xx.json>...",
    );
    process.exit(2);
  }

  const sources = JSON.parse(readFileSync(sourceFile, "utf8"));
  if (Object.keys(sources).length === 0) {
    console.log(
      "::warning title=No source messages::Placeholders are not compared, only the ICU syntax is checked",
    );
  }
  const summaryRows = [];
  for (const file of translationFiles) {
    const language = /^messages\.(.+)\.json$/.exec(basename(file))?.[1] ?? file;
    const translations = JSON.parse(readFileSync(file, "utf8"));
    const { valid, removed } = validateTranslations(translations, sources);
    writeFileSync(file, JSON.stringify(valid, null, 2) + "\n");

    console.log(
      `${language}: ${Object.keys(valid).length} valid, ${removed.length} removed`,
    );
    for (const { id, reason } of removed) {
      console.log(
        `::warning title=Invalid translation removed::${escapeWorkflowCommand(`[${language}] ${id}: ${reason}`)}`,
      );
      summaryRows.push(
        `| ${language} | ${id} | ${escapeTableCell(reason)} | ${escapeTableCell(String(translations[id]))} |`,
      );
    }
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const summary =
      summaryRows.length === 0
        ? "### Translations\n\nAll translations are valid.\n"
        : [
            "### Invalid translations (removed, shown in English instead)",
            "",
            "Fix them in POEditor and re-run this workflow.",
            "",
            "| Language | ID | Reason | Translation |",
            "| --- | --- | --- | --- |",
            ...summaryRows,
            "",
          ].join("\n");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
