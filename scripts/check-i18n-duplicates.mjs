#!/usr/bin/env node
/**
 * Fails if the extracted translation file contains the same text more than once
 * (same meaning, ignoring whitespace), e.g. `<button i18n> Save </button>` next to `<button i18n>Save</button>`.
 * Such duplicates have different message IDs and have to be translated twice.
 * See src/app/core/language/README.md ("Reuse existing texts").
 *
 * Run it with
 *   npm run check-i18n-duplicates
 * or on an existing extraction (XLIFF 1.2 or 2.0)
 *   node scripts/check-i18n-duplicates.mjs <path-to-messages.xlf>
 */

import { readFileSync } from "node:fs";
import { extname, resolve, sep } from "node:path";

/**
 * Duplicates that existed when this check was introduced.
 * Merge them (and remove them here) once the translations have been aligned in POEditor.
 * Do not add new entries: reuse the existing text or give the text a meaning (`i18n="meaning|description"`).
 */
const KNOWN_DUPLICATES = [
  "+{$INTERPOLATION} more",
  "Add Condition",
  "Add New",
  "All",
  "Any",
  "Change Log",
  "Clear",
  "Configure Permissions",
  "Continue",
  "Deadline",
  "Delete",
  "Download",
  "Last month",
  "Last updated",
  "Participant",
  "Record",
  "Setup Wizard",
  "Update related records",
];

// only read .xlf files inside the project folder
const file = resolve(process.argv[2] ?? "");
if (!file.startsWith(process.cwd() + sep) || extname(file) !== ".xlf") {
  console.error(
    "Usage: node scripts/check-i18n-duplicates.mjs <messages.xlf inside the project folder>",
  );
  process.exit(2);
}
const xlf = readFileSync(file, "utf8");

/** Text of a <source> element with placeholders as `{$NAME}` and whitespace collapsed. */
function normalizedText(source) {
  // placeholder name: XLIFF 2.0 `<ph equiv="NAME" …/>`, XLIFF 1.2 `<x id="NAME" …/>`
  const placeholder = (tag) =>
    `{$${(tag.match(/\sequiv="([^"]*)"/) ?? tag.match(/\sid="([^"]*)"/))?.[1]}}`;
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

const units = xlf.matchAll(
  /<(?:trans-unit|unit)\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/(?:trans-unit|unit)>/g,
);
const messagesByText = new Map();
for (const [, id, body] of units) {
  const source = body.match(/<source>([\s\S]*?)<\/source>/)?.[1] ?? "";
  const meaning =
    body.match(
      /<note[^>]*(?:from|category)="meaning"[^>]*>([\s\S]*?)<\/note>/,
    )?.[1] ?? "";
  const text = normalizedText(source);
  const key = JSON.stringify([text, meaning.trim()]);
  messagesByText.set(key, [...(messagesByText.get(key) ?? []), id]);
}

const duplicates = [...messagesByText.entries()]
  .filter(([, ids]) => ids.length > 1)
  .map(([key, ids]) => ({
    text: JSON.parse(key)[0],
    meaning: JSON.parse(key)[1],
    ids,
  }))
  .filter(({ text, meaning }) => meaning || !KNOWN_DUPLICATES.includes(text));

if (duplicates.length === 0) {
  console.log(
    `No new duplicate texts among ${messagesByText.size} translatable texts.`,
  );
  process.exit(0);
}
console.error(
  "These texts are extracted more than once with different message IDs, mostly because of leading/trailing whitespace" +
    " (Prettier puts the text of a long <button>, <div> or <th> on its own line).\n" +
    "Use exactly the same text, e.g. by wrapping it: <button ...><ng-container i18n>Save</ng-container></button>\n",
);
for (const { text, meaning, ids } of duplicates) {
  console.error(
    `- "${text}"${meaning ? ` (meaning "${meaning}")` : ""}: ${ids.join(", ")}`,
  );
}
process.exit(1);
