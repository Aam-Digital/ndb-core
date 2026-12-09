#!/usr/bin/env tsx
/**
 * Fails if the extracted translation file contains the same text more than once
 * (same meaning, ignoring whitespace), e.g. `<button i18n> Save </button>` next to `<button i18n>Save</button>`.
 * Such duplicates have different message IDs and have to be translated twice.
 * If the same text really has different senses, give each one a meaning (`i18n="meaning|description"`).
 * See src/app/core/language/README.md ("Reuse existing texts").
 *
 * Run it with
 *   npm run check-i18n-duplicates
 * which extracts the texts into dist/i18n-check/ first.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

interface DuplicateText {
  text: string;
  meaning: string;
  ids: string[];
}

const xlf = readFileSync(
  fileURLToPath(new URL("../dist/i18n-check/messages.xlf", import.meta.url)),
  "utf8",
);

/** Placeholder name: XLIFF 2.0 `<ph equiv="NAME" …/>`, XLIFF 1.2 `<x id="NAME" …/>`. */
function placeholder(tag: string): string {
  const name = (tag.match(/\sequiv="([^"]*)"/) ??
    tag.match(/\sid="([^"]*)"/))?.[1];
  return `{$${name}}`;
}

/** Text of a <source> element with placeholders as `{$NAME}` and whitespace collapsed. */
function normalizedText(source: string): string {
  return source
    .replace(/<(?:x|ph)\b[^>]*\/>/g, placeholder)
    .replace(/<\/?[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Message IDs grouped by normalized text and meaning. */
const messagesByText = new Map<string, DuplicateText>();
const units = xlf.matchAll(
  /<(?:trans-unit|unit)\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/(?:trans-unit|unit)>/g,
);
for (const [, id, body] of units) {
  const source = body.match(/<source>([\s\S]*?)<\/source>/)?.[1] ?? "";
  const meaning = (
    body.match(
      /<note[^>]*(?:from|category)="meaning"[^>]*>([\s\S]*?)<\/note>/,
    )?.[1] ?? ""
  ).trim();
  const text = normalizedText(source);
  const key = JSON.stringify([text, meaning]);
  const message = messagesByText.get(key) ?? { text, meaning, ids: [] };
  message.ids.push(id);
  messagesByText.set(key, message);
}

const duplicates = [...messagesByText.values()].filter(
  ({ ids }) => ids.length > 1,
);

if (duplicates.length === 0) {
  console.log(
    `No duplicate texts among ${messagesByText.size} translatable texts.`,
  );
  process.exit(0);
}
console.error(
  "These texts are extracted more than once with different message IDs, mostly because of leading/trailing whitespace" +
    " (Prettier puts the text of a long <button>, <div> or <th> on its own line).\n" +
    "Use exactly the same text, e.g. by wrapping it: <button ...><ng-container i18n>Save</ng-container></button>\n" +
    'If the texts have a different sense, give them a meaning: i18n="meaning|description"\n',
);
for (const { text, meaning, ids } of duplicates) {
  const meaningInfo = meaning ? ` (meaning "${meaning}")` : "";
  console.error(`- "${text}"${meaningInfo}: ${ids.join(", ")}`);
}
process.exit(1);
