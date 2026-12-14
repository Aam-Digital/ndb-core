import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/** files of this repository on GitHub, followed by `/<ref>/<path>` */
export const GITHUB_RAW_URL =
  "https://raw.githubusercontent.com/Aam-Digital/ndb-core";

/** where the articles are kept: one folder per article */
export const HELP_CENTER_DIR = join(REPO_ROOT, "doc", "help-center");

/** the portal's default locale: articles in other locales are its translations */
export const DEFAULT_LOCALE = "en";

/** file name suffix of a translation's images: `screenshot.de.png` */
export function localeSuffix(locale: string): string {
  return locale === DEFAULT_LOCALE ? "" : `.${locale}`;
}
