import {
  appLabels,
  articleLocale,
  findTranslations,
  type Label,
  loadConfigLabels,
  loadSourceMessages,
  loadTranslatedMessages,
  normalizeLabel,
  searchLabels,
  SOURCE_LOCALE,
} from "./ui-labels.js";

/** longer labels (e.g. whole dialog texts) are cut in search results */
const MAX_LENGTH = 80;

/**
 * Print the exact labels the app shows in `locale` for the given English texts:
 * texts of the app itself and labels of the base configs (menus, fields, ...).
 * For English, this checks that the texts are exactly the ones in the app.
 */
export async function printLabels(
  requestedLocale: string,
  texts: string[],
  { search, refresh }: { search?: boolean; refresh?: boolean },
): Promise<void> {
  const locale = articleLocale(requestedLocale);
  const isSource = locale === SOURCE_LOCALE;
  const source = loadSourceMessages(refresh);
  const translated = isSource
    ? {}
    : await loadTranslatedMessages(locale, refresh);
  const configLabels = loadConfigLabels(locale);
  const show = (text: string | undefined, english: string) => {
    if (isSource) return `"${shorten(text ?? english)}"`;
    return text === undefined || text === english
      ? `"${english}" (as in English)`
      : `"${shorten(text)}"`;
  };

  for (const text of texts) {
    if (search) {
      const found = searchLabels(text, [
        ...appLabels(source, translated),
        ...configLabels,
      ]);
      console.log(`${text}:`);
      console.log(
        found
          .map(
            (l: Label) =>
              `  "${shorten(l.label)}" → ${show(l.translation, shorten(l.label))} (${l.origin})`,
          )
          .join("\n") || "  (nothing found)",
      );
      continue;
    }

    const results = [
      ...findTranslations(text, source, translated).map(
        (t) => `${show(t, normalizeLabel(text))} (app)`,
      ),
      ...new Set(
        configLabels
          .filter((l) => l.label === normalizeLabel(text))
          .map((l) => `${show(l.translation, l.label)} (${l.origin})`),
      ),
    ];
    console.log(
      `"${text}" → ${results.length ? results.join(", ") : "not found (check the exact English text, or try --search)"}`,
    );
  }
  if (!search && !isSource) {
    console.log(
      "Texts of the base configs (menus, fields) depend on the setup of the system: " +
        "the app shows them only where it was set up with that use case and language.",
    );
  }
}

function shorten(text: string): string {
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;
}
