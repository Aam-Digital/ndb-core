import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Exact UI labels of the app in other languages, to write translated articles
 * and to locate elements in localized screenshots.
 *
 * The English source texts come from `ng extract-i18n`, the translations
 * from the files the app loads at runtime (published on the gh-pages branch).
 * Both are cached in `node_modules/.cache/help-center/`.
 */

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CACHE_DIR = join(REPO_ROOT, "node_modules", ".cache", "help-center");
const TRANSLATIONS_URL =
  "https://raw.githubusercontent.com/Aam-Digital/ndb-core/gh-pages/locale/latest";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** id → message, as in Angular's JSON translation format */
type Messages = Record<string, string>;

/** The source locale of the app: its texts are the English labels themselves. */
export const SOURCE_LOCALE = "en";

/**
 * Collapse whitespace and drop placeholders such as `{$INTERPOLATION}`,
 * so a label matches what users see regardless of template formatting.
 */
export function normalizeLabel(text: string): string {
  return text
    .replace(/\{\$[^}]*\}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** All translations of a label, given the source and translated messages. */
export function findTranslations(
  label: string,
  source: Messages,
  translated: Messages,
): string[] {
  const wanted = normalizeLabel(label);
  const results = new Set<string>();
  for (const [id, text] of Object.entries(source)) {
    if (normalizeLabel(text) === wanted && translated[id]) {
      results.add(normalizeLabel(translated[id]));
    }
  }
  return [...results];
}

/** Labels whose source text contains `query` (case-insensitive), with their translation. */
export function searchLabels(
  query: string,
  source: Messages,
  translated: Messages | undefined,
): { label: string; translation?: string }[] {
  const wanted = normalizeLabel(query).toLowerCase();
  const results = new Map<string, Set<string>>();
  for (const [id, text] of Object.entries(source)) {
    const label = normalizeLabel(text);
    if (!label.toLowerCase().includes(wanted)) continue;
    const translations = results.get(label) ?? new Set<string>();
    if (translated?.[id]) translations.add(normalizeLabel(translated[id]));
    results.set(label, translations);
  }
  return [...results].flatMap(([label, translations]) =>
    translations.size
      ? [...translations].map((translation) => ({ label, translation }))
      : [{ label }],
  );
}

function isFresh(path: string, refresh: boolean): boolean {
  return (
    !refresh &&
    existsSync(path) &&
    Date.now() - statSync(path).mtimeMs < MAX_AGE_MS
  );
}

/**
 * The English source messages of the current code.
 * Extracting them builds the app's templates, which takes a minute or two.
 */
export function loadSourceMessages(refresh = false): Messages {
  const path = join(CACHE_DIR, "messages.json");
  if (!isFresh(path, refresh)) {
    console.log("Extracting the app's UI texts (ng extract-i18n) ...");
    execFileSync(
      "npx",
      ["ng", "extract-i18n", "--format", "json", "--output-path", CACHE_DIR],
      { cwd: REPO_ROOT, stdio: ["ignore", "ignore", "inherit"] },
    );
  }
  return JSON.parse(readFileSync(path, "utf8")).translations as Messages;
}

/** The published translations of the app for `locale` (e.g. "de"). */
export async function loadTranslatedMessages(
  locale: string,
  refresh = false,
): Promise<Messages> {
  const path = join(CACHE_DIR, `messages.${locale}.json`);
  if (!isFresh(path, refresh)) {
    const url = `${TRANSLATIONS_URL}/messages.${locale}.json`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(
        `No published translations for "${locale}" (${response.status} ${url})`,
      );
    }
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(path, await response.text(), "utf8");
  }
  const json = JSON.parse(readFileSync(path, "utf8"));
  return (json.translations ?? json) as Messages;
}

/** The path of the cached translations file of `locale`, for serving it to the app. */
export function translatedMessagesPath(locale: string): string {
  return join(CACHE_DIR, `messages.${locale}.json`);
}

/**
 * Lookup of exact UI labels in `locale`:
 * `label("View change log")` gives "Änderungsprotokoll anzeigen" for "de".
 */
export async function createLabelLookup(
  locale: string,
): Promise<(english: string) => string> {
  if (locale === SOURCE_LOCALE) {
    return (english) => english;
  }
  const source = loadSourceMessages();
  const translated = await loadTranslatedMessages(locale);
  return (english) => {
    const [translation, ...others] = findTranslations(
      english,
      source,
      translated,
    );
    if (!translation) {
      throw new Error(
        `No "${locale}" translation of the UI text "${english}" (check the exact English text)`,
      );
    }
    if (others.length) {
      throw new Error(
        `The UI text "${english}" has several "${locale}" translations: ` +
          [translation, ...others].map((t) => `"${t}"`).join(", "),
      );
    }
    return translation;
  };
}
