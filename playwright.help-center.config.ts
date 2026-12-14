import "tsx/esm";
import { defineConfig } from "@playwright/test";

// loaded after tsx is registered, which resolves the `.js` import to the `.ts` file
const { default: baseConfig } = await import("./playwright.config.js");

/**
 * Takes the screenshots of the Help Center articles (doc/help-center/<article>/screenshots.ts),
 * once per language. Not part of the e2e test run, see doc/help-center/README.md#screenshots
 */
const LOCALES = ["en", "de", "fr", "es", "ar"];

// `articleLocale`: option of doc/help-center/_tooling/screenshot-test.ts
export default defineConfig<{ articleLocale: string }>({
  ...baseConfig,
  testDir: "./doc/help-center",
  testMatch: "**/screenshots.ts",
  outputDir: "test-results/help-center",
  reporter: [["list"]],
  retries: 0,
  use: {
    ...baseConfig.use,
    trace: "off",
    viewport: { width: 1280, height: 720 },
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : undefined,
  },
  projects: LOCALES.map((locale) => ({
    name: locale,
    use: { articleLocale: locale },
  })),
});
