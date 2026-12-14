import {
  findTranslations,
  loadConfigLabels,
  loadSourceMessages,
  loadTranslatedMessages,
  searchLabels,
  SOURCE_LOCALE,
} from "./ui-labels.js";

/**
 * Print the exact labels the app shows in `locale` for the given English texts:
 * texts of the app itself and labels of the base configs (menus, fields, ...).
 */
export async function printLabels(
  locale: string,
  texts: string[],
  { search, refresh }: { search?: boolean; refresh?: boolean },
): Promise<void> {
  const source = loadSourceMessages(refresh);
  const translated =
    locale === SOURCE_LOCALE
      ? undefined
      : await loadTranslatedMessages(locale, refresh);
  const configLabels = locale === SOURCE_LOCALE ? [] : loadConfigLabels(locale);

  for (const text of texts) {
    if (search) {
      const query = text.toLowerCase();
      const found = [
        ...searchLabels(text, source, translated).map(
          (l) =>
            `"${l.label}" → ${l.translation ? `"${l.translation}"` : "(not translated)"} (app)`,
        ),
        ...configLabels
          .filter((l) => l.label.toLowerCase().includes(query))
          .map(
            (l) => `"${l.label}" → "${l.translation}" (config: ${l.useCase})`,
          ),
      ];
      console.log(`${text}:`);
      console.log(
        [...new Set(found)].map((line) => `  ${line}`).join("\n") ||
          "  (nothing found)",
      );
      continue;
    }

    const app = translated
      ? findTranslations(text, source, translated).map((t) => `"${t}" (app)`)
      : [];
    const config = [
      ...new Set(
        configLabels
          .filter((l) => l.label === text)
          .map((l) => `"${l.translation}" (config: ${l.useCase})`),
      ),
    ];
    const results = [...app, ...config];
    console.log(
      `"${text}" → ${results.length ? results.join(", ") : "(no translation found, try --search)"}`,
    );
  }
}
