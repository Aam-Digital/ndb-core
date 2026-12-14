/**
 * Base for the `screenshots.ts` scripts of the Help Center articles.
 * See doc/help-center/README.md#screenshots
 *
 * Each script runs once per language (Playwright project, see
 * playwright.help-center.config.ts), in the app switched to that language,
 * and saves its screenshots next to the article: `<name>.png` for English,
 * `<name>.<locale>.png` for other languages.
 * A language is skipped if the article has no `<locale>.md` in its folder.
 */
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { expect, loadApp, Page, test as e2eTest } from "#e2e/fixtures.js";
import {
  createLabelLookup,
  loadTranslatedMessages,
  SOURCE_LOCALE,
  translatedMessagesPath,
} from "../../../cli/help-center/ui-labels.js";

export { expect, loadApp };
export type { Page };

export interface HelpCenterOptions {
  /** language of the article, as in the file name of the article (`en`, `de`, ...) */
  articleLocale: string;
}

interface HelpCenterFixtures {
  /**
   * The exact UI label in the language of this run, given its English text:
   * `page.getByRole("menuitem", { name: label("View change log") })`.
   * Only for texts of the app itself; texts from the config (menu entries,
   * field labels) are shown as the demo's config defines them.
   */
  label: (english: string) => string;
  /** Save a screenshot of the page as `<name>.png` (or `<name>.<locale>.png`) next to the article. */
  saveScreenshot: (name: string) => Promise<void>;
}

/** the locale id the app uses, if different from the article's */
const APP_LOCALES: Record<string, string> = { en: "en-US" };

export const test = e2eTest.extend<
  Pick<HelpCenterFixtures, "saveScreenshot"> & { languageSetup: void },
  HelpCenterOptions & Pick<HelpCenterFixtures, "label">
>({
  articleLocale: [SOURCE_LOCALE, { option: true, scope: "worker" }],

  // a screenshot run documents the app, it does not test it
  allowedConsoleErrors: [/./],

  // once per worker: the first lookup may extract the UI texts (ng extract-i18n) for a minute or two
  label: [
    async ({ articleLocale }, use) => {
      await use(await createLabelLookup(articleLocale));
    },
    { scope: "worker", timeout: 300_000 },
  ],

  languageSetup: [
    async ({ page, articleLocale }, use, testInfo) => {
      const articleFile = join(dirname(testInfo.file), `${articleLocale}.md`);
      testInfo.skip(
        !existsSync(articleFile),
        `no ${basename(articleFile)} for this article`,
      );

      const appLocale = APP_LOCALES[articleLocale] ?? articleLocale;
      await page.addInitScript(
        (locale) => localStorage.setItem("locale", locale),
        appLocale,
      );
      if (articleLocale !== SOURCE_LOCALE) {
        // serve the same translations that `label()` uses
        await loadTranslatedMessages(articleLocale);
        const translations = readFileSync(
          translatedMessagesPath(articleLocale),
          "utf8",
        );
        await page.route(`**/messages.${articleLocale}.json`, (route) =>
          route.fulfill({
            contentType: "application/json",
            headers: { "Access-Control-Allow-Origin": "*" },
            body: translations,
          }),
        );
      }
      await use();
    },
    { auto: true },
  ],

  saveScreenshot: async ({ page, articleLocale }, use, testInfo) => {
    const suffix = articleLocale === SOURCE_LOCALE ? "" : `.${articleLocale}`;
    await use(async (name) => {
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(dirname(testInfo.file), `${name}${suffix}.png`),
        animations: "disabled",
        caret: "hide",
      });
    });
  },
});
