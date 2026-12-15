import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  isTranslatableText,
  pickForLocale,
} from "../../src/app/core/config/multi-lingual-config.js";
import { AVAILABLE_LOCALE_IDS } from "../../src/app/core/language/available-locales.js";
import { DEFAULT_LOCALE, GITHUB_RAW_URL, REPO_ROOT } from "./paths.js";

/**
 * Exact UI labels of the app in other languages, to write translated articles
 * and to locate elements in localized screenshots.
 *
 * The English source texts come from `ng extract-i18n`, the translations
 * from the files the app loads at runtime (published on the gh-pages branch).
 * Both are cached in `node_modules/.cache/help-center/`: the source texts until the
 * app's code changes, the translations for a day.
 */

/** relative to REPO_ROOT, as it is passed on a command line (a path with spaces breaks it on Windows) */
const CACHE_DIR_NAME = join("node_modules", ".cache", "help-center");
const CACHE_DIR = join(REPO_ROOT, CACHE_DIR_NAME);
const TRANSLATIONS_URL = `${GITHUB_RAW_URL}/gh-pages/locale/latest`;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** id → message, as in Angular's JSON translation format */
type Messages = Record<string, string>;

/** The source locale of the app: its texts are the English labels themselves (the articles' default locale). */
export const SOURCE_LOCALE = DEFAULT_LOCALE;

/** the locale id the app uses for an article locale, if different */
const APP_LOCALES: Record<string, string> = { en: "en-US" };

/** the locale id the app uses for an article locale, e.g. "en" → "en-US" */
export function appLocale(articleLocale: string): string {
  return APP_LOCALES[articleLocale] ?? articleLocale;
}

/** the article locale for a locale as the app or a writer may give it, e.g. "en-US" → "en", "DE" → "de" */
export function articleLocale(locale: string): string {
  const normalized = locale.replace(/^[a-z]{2}/i, (lang) => lang.toLowerCase());
  return (
    Object.entries(APP_LOCALES).find(([, app]) => app === normalized)?.[0] ??
    normalized
  );
}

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
 * All texts the app shows for a label, given the source and translated messages.
 * Messages with exactly this text win; only without one, a message that adds a placeholder
 * before or after the text counts (e.g. "Created by" for "Created by {$user}").
 * An untranslated message shows the English text, as the app does.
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
    const translation = translated[id] || text;
    if (collapse(text) === wanted) {
      exact.add(collapse(translation));
    } else if (withoutOuterPlaceholders(text) === wanted) {
      const stripped = withoutOuterPlaceholders(translation);
      if (stripped) partial.add(stripped);
    }
  }
  return [...(exact.size ? exact : partial)];
}

/** A UI text with what the app shows for it in a language. */
export interface Label {
  label: string;
  /** undefined if not translated: the app shows the English text */
  translation?: string;
  /** "app", or the base config (use case) that defines it, e.g. "config: education" */
  origin: string;
}

/** The app's texts as labels, placeholders left out. */
export function appLabels(source: Messages, translated: Messages): Label[] {
  return Object.entries(source).map(([id, text]) => ({
    label: normalizeLabel(text),
    translation: translated[id] ? normalizeLabel(translated[id]) : undefined,
    origin: "app",
  }));
}

/**
 * Labels containing `query` (case-insensitive), without duplicates:
 * exact matches first, then those starting with it.
 */
export function searchLabels(query: string, labels: Label[]): Label[] {
  const wanted = normalizeLabel(query).toLowerCase();
  const rank = (label: string) => {
    if (label === wanted) return 0;
    return label.startsWith(wanted) ? 1 : 2;
  };
  const unique = new Map<string, Label>();
  for (const label of labels) {
    if (label.label.toLowerCase().includes(wanted)) {
      unique.set(JSON.stringify(label), label);
    }
  }
  return [...unique.values()].sort(
    (a, b) => rank(a.label.toLowerCase()) - rank(b.label.toLowerCase()),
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
    console.log(
      "Extracting the app's UI texts (ng extract-i18n), this takes a minute or two ...",
    );
    // the Angular CLI of the repository, run by this Node (no lookup on the PATH)
    execFileSync(
      process.execPath,
      [
        join(REPO_ROOT, "node_modules", "@angular", "cli", "bin", "ng.js"),
        "extract-i18n",
        "--format",
        "json",
        "--output-path",
        CACHE_DIR_NAME,
      ],
      {
        cwd: REPO_ROOT,
        stdio: ["ignore", "ignore", "inherit"],
        env: { ...process.env, NG_CLI_ANALYTICS: "false" },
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
    const response = await fetch(url).catch((e: Error) => e);
    if (response instanceof Error || !response.ok) {
      const reason =
        response instanceof Error
          ? `${response.message}, offline?`
          : response.status;
      if (!existsSync(path)) {
        throw new Error(
          `Could not load the "${locale}" translations (${reason}: ${url})`,
        );
      }
      console.warn(
        `⚠ Could not update the "${locale}" translations (${reason}): using the ones downloaded before`,
      );
    } else {
      mkdirSync(CACHE_DIR, { recursive: true });
      writeFileSync(path, await response.text(), "utf8");
    }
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
  const source = loadSourceMessages();
  // for English too: catches a text that is not exactly the one in the app
  const translated =
    locale === SOURCE_LOCALE ? {} : await loadTranslatedMessages(locale);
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

const BASE_CONFIGS_DIR = join(REPO_ROOT, "src", "assets", "base-configs");

/** config properties that hold a text shown to users (as in `multi-lingual-config.ts`) */
const TEXT_PROPERTIES = new Set([
  "label",
  "labelShort",
  "labelPlural",
  "description",
  "title",
  "header",
]);

/**
 * The texts of a base config with what the app shows for them in `locale`, e.g. menu entries
 * and field labels. A plain text, or a translation without this language, is shown in English
 * (`translation` undefined). Some `title`s hold a field id: they show up like a label.
 */
export function collectConfigLabels(
  config: unknown,
  locale: string,
  useCase: string,
): Label[] {
  const configLocale = appLocale(locale);
  const origin = `config: ${useCase}`;
  const labels: Label[] = [];
  const add = (text: unknown) => {
    if (typeof text === "string" && text.trim()) {
      labels.push({ label: collapse(text), translation: undefined, origin });
    } else if (isTranslatableText(text, AVAILABLE_LOCALE_IDS)) {
      const english = pickForLocale(text, appLocale(SOURCE_LOCALE));
      const translation = pickForLocale(text, configLocale);
      if (english) {
        labels.push({
          label: collapse(english),
          translation: translation && collapse(translation),
          origin,
        });
      }
    }
  };
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (TEXT_PROPERTIES.has(key)) add(item);
        visit(item);
      }
    }
  };
  visit(config);
  return labels;
}

/**
 * The labels all base configs translate into `locale`.
 * Which of them the app shows depends on the use case the demo or system was set up with.
 */
export function loadConfigLabels(locale: string): Label[] {
  const labels: Label[] = [];
  for (const useCase of readdirSync(BASE_CONFIGS_DIR, {
    withFileTypes: true,
  })) {
    if (!useCase.isDirectory()) continue;
    for (const file of readdirSync(join(BASE_CONFIGS_DIR, useCase.name))) {
      if (!file.endsWith(".json")) continue;
      const json: unknown = JSON.parse(
        readFileSync(join(BASE_CONFIGS_DIR, useCase.name, file), "utf8"),
      );
      labels.push(...collectConfigLabels(json, locale, useCase.name));
    }
  }
  return labels;
}
