import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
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
 * Both are cached in `node_modules/.cache/help-center/`: the source texts until the
 * app's code changes, the translations for a day.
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

/** a placeholder in a message, e.g. `{$INTERPOLATION}` */
const PLACEHOLDER = /\{\$[^}]*\}/g;

/** Collapse whitespace, so a label matches what users see regardless of template formatting. */
function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The text without placeholders at its start or end, or undefined if it has one inside. */
function withoutOuterPlaceholders(text: string): string | undefined {
  const stripped = collapse(
    text.replace(/^(\s*\{\$[^}]*\})+|(\{\$[^}]*\}\s*)+$/g, ""),
  );
  return stripped.includes("{$") ? undefined : stripped;
}

/** A label as shown to users: whitespace collapsed, placeholders removed. */
export function normalizeLabel(text: string): string {
  return collapse(text.replace(PLACEHOLDER, ""));
}

/**
 * All translations of a label, given the source and translated messages.
 * Messages with exactly this text win; only without one, a message that adds a placeholder
 * before or after the text counts (e.g. "Created by" for "Created by {$user}").
 */
export function findTranslations(
  label: string,
  source: Messages,
  translated: Messages,
): string[] {
  const wanted = collapse(label);
  const exact = new Set<string>();
  const partial = new Set<string>();
  for (const [id, text] of Object.entries(source)) {
    const translation = translated[id];
    if (!translation) continue;
    if (collapse(text) === wanted) {
      exact.add(collapse(translation));
    } else if (withoutOuterPlaceholders(text) === wanted) {
      const stripped = withoutOuterPlaceholders(translation);
      if (stripped) partial.add(stripped);
    }
  }
  return [...(exact.size ? exact : partial)];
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

/** whether a template or code file of the app changed after `time` */
function sourcesChangedSince(
  time: number,
  dir = join(REPO_ROOT, "src"),
): boolean {
  return readdirSync(dir, { withFileTypes: true }).some((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourcesChangedSince(time, path);
    return /\.(ts|html)$/.test(entry.name) && statSync(path).mtimeMs > time;
  });
}

/**
 * The English source messages of the current code, extracted again when the code changed.
 * Extracting them builds the app's templates, which takes a minute or two.
 */
export function loadSourceMessages(refresh = false): Messages {
  const path = join(CACHE_DIR, "messages.json");
  if (
    refresh ||
    !existsSync(path) ||
    sourcesChangedSince(statSync(path).mtimeMs)
  ) {
    console.log("Extracting the app's UI texts (ng extract-i18n) ...");
    execFileSync(
      "npx",
      ["ng", "extract-i18n", "--format", "json", "--output-path", CACHE_DIR],
      {
        cwd: REPO_ROOT,
        stdio: ["ignore", "ignore", "inherit"],
        shell: process.platform === "win32",
      },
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

/** A label of a base config with its translation, e.g. a menu entry or field label. */
export interface ConfigLabel {
  label: string;
  translation: string;
  /** the base config (use case) that defines it, e.g. "education" */
  useCase: string;
}

const BASE_CONFIGS_DIR = join(REPO_ROOT, "src", "assets", "base-configs");

/**
 * The labels the base configs translate into `locale` (objects like `{ "en-US": ..., "de": ... }`).
 * Which of them the app shows depends on the use case the demo or system was set up with.
 */
export function loadConfigLabels(locale: string): ConfigLabel[] {
  const labels: ConfigLabel[] = [];
  const visit = (value: unknown, useCase: string) => {
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, useCase));
    } else if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      const [english, translation] = [record["en-US"], record[locale]];
      if (typeof english === "string" && typeof translation === "string") {
        labels.push({
          label: collapse(english),
          translation: collapse(translation),
          useCase,
        });
      }
      Object.values(record).forEach((item) => visit(item, useCase));
    }
  };
  for (const useCase of readdirSync(BASE_CONFIGS_DIR, {
    withFileTypes: true,
  })) {
    if (!useCase.isDirectory()) continue;
    for (const file of readdirSync(join(BASE_CONFIGS_DIR, useCase.name))) {
      if (!file.endsWith(".json")) continue;
      const json: unknown = JSON.parse(
        readFileSync(join(BASE_CONFIGS_DIR, useCase.name, file), "utf8"),
      );
      visit(json, useCase.name);
    }
  }
  return labels;
}
