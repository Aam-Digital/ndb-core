import "tsx/esm";
// the config itself is no test, so it uses Playwright directly, not the e2e fixtures
// eslint-disable-next-line no-restricted-imports
import { defineConfig } from "@playwright/test";

// loaded after tsx is registered, which resolves the `.js` imports to the `.ts` files
const { default: baseConfig } = await import("../../playwright.config.js");
const { AVAILABLE_LOCALE_IDS } =
  await import("../../src/app/core/language/available-locales.js");
const { articleLocale } = await import("../../cli/help-center/ui-labels.js");

// every language of the app, as article locale (e.g. "en-US" → "en")
const LOCALES = AVAILABLE_LOCALE_IDS.map(articleLocale);

/**
 * Takes the screenshots of the Help Center articles (<article>/screenshots.ts in this folder),
 * once per language. Not part of the e2e test run, see README.md#screenshots.
 * Paths are relative to this folder.
 * `articleLocale`: option of doc/help-center/_tooling/screenshot-test.ts
 */
export default defineConfig<{ articleLocale: string }>({
  ...baseConfig,
  testDir: ".",
  testMatch: "**/screenshots.ts",
  outputDir: "../../test-results/help-center",
  reporter: [["list"]],
  retries: 0,
  // one at a time: the first label lookup extracts the UI texts into a shared cache
  workers: 1,
  // the server of the base config (in CI) runs in the repository root
  webServer: baseConfig.webServer && { ...baseConfig.webServer, cwd: "../.." },
  use: {
    ...baseConfig.use,
    trace: "off",
    // optional, for environments with a preinstalled browser of another Playwright version
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : undefined,
  },
  projects: LOCALES.map((locale) => ({
    name: locale,
    use: { articleLocale: locale },
  })),
});
