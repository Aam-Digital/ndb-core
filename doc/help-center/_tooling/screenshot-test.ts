/**
 * Base for the `screenshots.ts` scripts of the Help Center articles.
 * See doc/help-center/README.md#screenshots
 *
 * Each script runs once per language (Playwright project, see
 * doc/help-center/playwright.config.ts), in the app switched to that language,
 * and saves its screenshots next to the article: `<name>.png` for English,
 * `<name>.<locale>.png` for other languages.
 * A language is skipped if the article has no `<locale>.md` in its folder.
 */
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { expect, loadApp, Page, test as e2eTest } from "#e2e/fixtures.js";
import {
  DEFAULT_LOCALE,
  localeSuffix,
} from "../../../cli/help-center/paths.js";
import {
  appLocale,
  createLabelLookup,
  loadTranslatedMessages,
  SOURCE_LOCALE,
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

export const test = e2eTest.extend<
  Pick<HelpCenterFixtures, "saveScreenshot"> & { languageSetup: void },
  HelpCenterOptions & Pick<HelpCenterFixtures, "label">
>({
  articleLocale: [DEFAULT_LOCALE, { option: true, scope: "worker" }],

  // a screenshot run documents the app, it does not test it
  allowedConsoleErrors: [[/./], { scope: "test" }],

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

      await page.addInitScript(
        (locale) => localStorage.setItem("locale", locale),
        appLocale(articleLocale),
      );
      if (articleLocale !== SOURCE_LOCALE) {
        // serve the same translations that `label()` uses
        const translations = await loadTranslatedMessages(articleLocale);
        await page.route(`**/messages.${articleLocale}.json`, (route) =>
          route.fulfill({
            json: translations,
            headers: { "Access-Control-Allow-Origin": "*" },
          }),
        );
      }
      await use();
    },
    { auto: true },
  ],

  saveScreenshot: async ({ page, articleLocale }, use, testInfo) => {
    const suffix = localeSuffix(articleLocale);
    await use(async (name) => {
      // the caller waits for the content to show; this covers what loads after it
      await expect(page.locator("[aria-busy='true']")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: join(dirname(testInfo.file), `${name}${suffix}.png`),
        animations: "disabled",
        caret: "hide",
      });
    });
  },
});
