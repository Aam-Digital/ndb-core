// provides the global $localize function for the app code imported below;
// in the browser build this comes from the polyfills bundle instead
import "@angular/localize/init";
// eslint-disable-next-line no-restricted-imports
import { Download, expect, Page, test as base } from "@playwright/test";
// eslint-disable-next-line no-restricted-imports
import {
  argosScreenshot as argosScreenshotBase,
  ArgosScreenshotOptions,
} from "@argos-ci/playwright";
import { Injector } from "@angular/core";
import { AttendanceDatatype } from "#src/app/features/attendance/model/attendance.datatype.js";
import { ConfigurableEnumDatatype } from "#src/app/core/basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype.js";
import { ConfigurableEnumService } from "#src/app/core/basic-datatypes/configurable-enum/configurable-enum.service.js";
import { DateDatatype } from "#src/app/core/basic-datatypes/date/date.datatype.js";
import { DateOnlyDatatype } from "#src/app/core/basic-datatypes/date-only/date-only.datatype.js";
import { DateRangeDatatype } from "#src/app/core/basic-datatypes/date-range/date-range.datatype.js";
import { DateWithAgeDatatype } from "#src/app/core/basic-datatypes/date-with-age/date-with-age.datatype.js";
import { EntityDatatype } from "#src/app/core/basic-datatypes/entity/entity.datatype.js";
import { LongTextDatatype } from "#src/app/core/basic-datatypes/string/long-text.datatype.js";
import { NumberDatatype } from "#src/app/core/basic-datatypes/number/number.datatype.js";
import { StringDatatype } from "#src/app/core/basic-datatypes/string/string.datatype.js";
import defaultJsonConfig from "#src/assets/base-configs/all-features/Config_CONFIG_ENTITY.json";
import { faker } from "#src/app/core/demo-data/faker.js";
import {
  EntityRegistry,
  entityRegistry,
} from "#src/app/core/entity/database-entity.decorator.js";
import { DefaultDatatype } from "#src/app/core/entity/default-datatype/default.datatype.js";
import { EntityConfigService } from "#src/app/core/entity/entity-config.service.js";
import { EntityConfigReadyService } from "#src/app/core/entity/entity-config-ready.service.js";
import type { Entity } from "#src/app/core/entity/model/entity.js";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service.js";
import { LocationDatatype } from "#src/app/features/location/location.datatype.js";
import { type EntityConfig } from "#src/app/core/entity/entity-config.js";
import { GeoService } from "#src/app/features/location/geo.service";
import { EntityMapperService } from "#src/app/core/entity/entity-mapper/entity-mapper.service";
import { EntityActionsService } from "#src/app/core/entity/entity-actions/entity-actions.service";
import { ConfigService } from "#src/app/core/config/config.service";
import { EventAttendanceMapDatatype } from "#src/app/features/attendance/deprecated/event-attendance-map.datatype";

export { expect };
export type { Page };

/** The mocked "now" date to which e2e tests are fixed. */
export const E2E_REF_DATE = "2025-01-23";

faker.setDefaultRefDate(E2E_REF_DATE);

/**
 * Console errors that are expected in every e2e run and therefore don't fail a test.
 *
 * Keep this list short and document the reason for each entry.
 * To allow errors that a single test triggers deliberately, use the `allowedConsoleErrors` option instead.
 */
const KNOWN_CONSOLE_ERRORS: RegExp[] = [
  // The app first requests the translations of its own version, which don't
  // exist for the e2e build (version 0.0.0), and then falls back to the latest.
  // The browser logs the 404 (stubbed in `stubExternalRequests`) as an error.
  /^Failed to load resource: .*404.*\/locale\/0\.0\.0\/messages\.\w+\.json/,
];

/** Options that tests can override with `test.use({ ... })`. */
export interface E2eOptions {
  /**
   * Patterns of console errors (and uncaught page errors) that the tests of this file or `describe` block
   * expect, e.g. because they deliberately trigger an error. Any other error fails the test.
   */
  allowedConsoleErrors: RegExp[];
}

export const test = base.extend<{ forEachTest: void } & E2eOptions>({
  allowedConsoleErrors: [[], { option: true }],

  forEachTest: [
    async ({ page, baseURL, allowedConsoleErrors }, use) => {
      // A worker runs several test files after each other, all using this faker instance.
      // Reseed it, so a test generates the same data however the tests are spread across workers.
      faker.seed(1);

      await page.clock.install();
      await page.clock.setFixedTime(E2E_REF_DATE);
      // The mock clock replaces `Date` with a function that always returns a
      // native `Date` object. Constructing a subclass (e.g. `DateWithAge`)
      // would therefore not create an instance of the subclass, unlike in a
      // real browser, and cause endless update loops in the app.
      // (A string, because the transpiled function would reference helpers
      // that don't exist in the browser.)
      await page.addInitScript({
        content: `globalThis.Date = new Proxy(Date, {
          construct(target, args, newTarget) {
            const date = Reflect.construct(target, args, newTarget);
            return Object.setPrototypeOf(date, newTarget.prototype);
          },
        });`,
      });
      await page.addInitScript((E2E_REF_DATE) => {
        // @ts-expect-error Because we install a mock clock, `Data.name` is
        // `ClockDate` and not `Date`. This would break the Entity Schema
        // service.
        Date.DATA_TYPE = "date";
        globalThis.NDB_E2E_REF_DATE = new Date(E2E_REF_DATE);
      }, E2E_REF_DATE);

      await stubExternalRequests(page, baseURL);
      const consoleErrors = collectConsoleErrors(page);

      await use();

      const allowed = [...KNOWN_CONSOLE_ERRORS, ...allowedConsoleErrors];
      const unexpectedErrors = consoleErrors.filter(
        (error) => !allowed.some((pattern) => pattern.test(error)),
      );
      expect(
        unexpectedErrors,
        "The app logged unexpected errors to the browser console. " +
          "Fix them or, if the test triggers them deliberately, " +
          "allow them with `test.use({ allowedConsoleErrors: [...] })`.",
      ).toEqual([]);
    },
    { auto: true },
  ],
});

/**
 * Record all `console.error` messages and uncaught exceptions of the page.
 */
function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      const { url, lineNumber } = message.location();
      errors.push(`${message.text()} (at ${url}:${lineNumber})`);
    }
  });
  page.on("pageerror", (error) => errors.push(error.stack ?? String(error)));
  return errors;
}

/** A transparent 1x1 PNG image. */
const EMPTY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

/**
 * Translations of the e2e build's version (0.0.0), which are never published.
 * The app requests them first and then falls back to the latest translations.
 */
const UNPUBLISHED_TRANSLATIONS = /\/locale\/0\.0\.0\/messages\.\w+\.json$/;

/**
 * Stub requests to external hosts that the tests should not depend on:
 * - images (e.g. map tiles) get an empty image,
 * - the unpublished translations of version 0.0.0 get a 404 right away.
 *   The CDN sometimes sends its 404 without a CORS header, which the browser
 *   logs as a CORS error instead of the known 404.
 *
 * Other external requests (e.g. the latest translations) are needed by the app and still go through.
 * Routes that a test registers itself take precedence over this one.
 */
async function stubExternalRequests(page: Page, baseURL: string | undefined) {
  const appOrigin = new URL(baseURL ?? "http://localhost:4200").origin;
  await page.route(
    (url) => url.origin !== appOrigin,
    (route) => {
      if (route.request().resourceType() === "image") {
        return route.fulfill({ contentType: "image/png", body: EMPTY_PNG });
      }
      if (UNPUBLISHED_TRANSLATIONS.test(route.request().url())) {
        return route.fulfill({
          status: 404,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      }
      return route.fallback();
    },
  );
}

/**
 * Marks the elements that a screenshot shows in their full height, see `expandScrollContainers()`
 * (set as `dataset.e2eFullHeight`).
 */
const FULL_HEIGHT_ATTRIBUTE = "data-e2e-full-height";

const ARGOS_BASE_CSS = [
  // Hide Material tooltips, which can appear from prior hover interactions and cause flaky screenshots
  ".mat-mdc-tooltip { display: none !important; }",
  // Hide the hover and focus highlight of buttons. Whether the button a dialog focuses on opening
  // is highlighted depends on how soon after the click that opened the dialog it gets the focus.
  ".mat-mdc-button-persistent-ripple::before { opacity: 0 !important; }",
  // Jump CSS transitions (e.g. of the dashboard widgets) to their end state
  "*, *::before, *::after { transition: none !important; }",
  // Let scroll containers marked by `expandScrollContainers()` grow to their full content height
  `[${FULL_HEIGHT_ATTRIBUTE}] { height: auto !important; max-height: none !important; overflow-y: visible !important; }`,
].join("\n");

export interface E2eScreenshotOptions extends ArgosScreenshotOptions {
  /**
   * Keep the scroll position within an open dialog, for a screenshot that deliberately
   * shows a part further down in the dialog. By default, dialogs are scrolled to the top.
   */
  keepDialogScroll?: boolean;
}

export async function argosScreenshot(
  page: Page,
  name: string,
  options?: E2eScreenshotOptions,
): Promise<void> {
  if (process.env.CI || process.env.SCREENSHOT) {
    const { argosCSS, keepDialogScroll, ...restOptions } = options || {};
    const fullPage = restOptions.fullPage ?? true;
    await waitForOpenDialogs(page);
    await alignContentWithSideNavigation(page);
    if (fullPage) {
      await expandScrollContainers(page);
    }
    await resetScroll(page, keepDialogScroll ?? false);
    const viewport = page.viewportSize();
    const fitViewport =
      fullPage && !restOptions.element && !restOptions.viewports && !!viewport;
    try {
      await argosScreenshotBase(page, name, {
        argosCSS: argosCSS ? `${ARGOS_BASE_CSS}\n${argosCSS}` : ARGOS_BASE_CSS,
        ...restOptions,
        fullPage,
        // runs after Argos applied its CSS (which lets scroll containers grow) and right before the capture
        beforeScreenshot: async (helpers) => {
          await restOptions.beforeScreenshot?.(helpers);
          if (fitViewport && (await fitViewportToPage(page))) {
            await alignContentWithSideNavigation(page);
          }
        },
      });
    } finally {
      if (fitViewport && viewport) {
        await page.setViewportSize(viewport);
      }
      // restore the layout for the next steps of the test
      await page.evaluate((attribute) => {
        for (const element of document.querySelectorAll<HTMLElement>(
          `[${attribute}]`,
        )) {
          delete element.dataset.e2eFullHeight;
        }
      }, FULL_HEIGHT_ATTRIBUTE);
    }
  }
}

/**
 * Make the viewport as tall as the page, so that the full page screenshot fits into it.
 *
 * For a page taller than the viewport, Chromium enlarges the viewport only while it captures the
 * full page screenshot. The app reacts to that resize (e.g. the side navigation container measures
 * the navigation again and shifts the content), and depending on the timing the screenshot shows
 * the page in the middle of that change. Resizing beforehand lets the page settle first.
 *
 * Measures the page height as Playwright does for full page screenshots.
 * Repeats the measurement as long as the page grows with the viewport (a few times at most).
 *
 * @returns whether the viewport was changed
 */
async function fitViewportToPage(page: Page): Promise<boolean> {
  let resized = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const viewport = page.viewportSize();
    const pageHeight = await page.evaluate(() =>
      Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.offsetHeight,
        document.body.clientHeight,
        document.documentElement.clientHeight,
      ),
    );
    if (!viewport || pageHeight <= viewport.height) {
      break;
    }
    await page.setViewportSize({ width: viewport.width, height: pageHeight });
    await page.waitForFunction(
      (height) => globalThis.innerHeight === height,
      pageHeight,
    );
    resized = true;
  }
  return resized;
}

/**
 * Let the main content start exactly where the side navigation ends.
 *
 * The side navigation container sets the margin of the content from the width of the navigation
 * when it changes during change detection. The navigation can become a little wider afterwards
 * (e.g. once the font is loaded), leaving the content shifted by a few pixels in some runs only.
 * A resize event makes it measure the navigation again.
 */
async function alignContentWithSideNavigation(page: Page): Promise<void> {
  await page.evaluate(() => globalThis.dispatchEvent(new Event("resize")));
  await page
    .waitForFunction(
      () => {
        const nav = document.querySelector("mat-sidenav.mat-drawer-side");
        const content = document.querySelector("mat-sidenav-content");
        if (!nav || !content || !nav.classList.contains("mat-drawer-opened")) {
          return true;
        }
        const navRect = nav.getBoundingClientRect();
        const contentRect = content.getBoundingClientRect();
        // the navigation is on the right in right-to-left languages
        return (
          Math.abs(contentRect.left - navRect.right) < 1 ||
          Math.abs(contentRect.right - navRect.left) < 1
        );
      },
      undefined,
      { timeout: 2_000 },
    )
    .catch(() => undefined);
}

/**
 * Mark scroll containers of the main content whose content is taller than they are,
 * together with their parents, so that the screenshot CSS lets them grow to the full height
 * of their content.
 *
 * A full page screenshot shows the whole page, but not what is scrolled out of view within
 * a container of a fixed height (e.g. the "Configure Data Structure" admin page).
 * Growing the containers makes the page itself as tall as the content.
 *
 * The side navigation and overlays (dialogs, menus) keep their size,
 * and so does the page while an overlay is open, as the screenshot is about the overlay then.
 */
async function expandScrollContainers(page: Page): Promise<void> {
  await page.evaluate(() => {
    const content = document.querySelector("mat-sidenav-content");
    if (!content || document.querySelector(".cdk-overlay-backdrop")) {
      return;
    }
    for (const element of content.querySelectorAll<HTMLElement>("*")) {
      const { overflowY } = globalThis.getComputedStyle(element);
      const scrollsVertically =
        (overflowY === "auto" || overflowY === "scroll") &&
        element.scrollHeight > element.clientHeight;
      if (!scrollsVertically) {
        continue;
      }
      let current: HTMLElement | null = element;
      while (current && current !== content) {
        current.dataset.e2eFullHeight = "";
        current = current.parentElement;
      }
    }
  });
}

/**
 * Wait until open dialogs have finished opening and moved the focus into them.
 *
 * A dialog focuses its first element only after its opening animation. Call this before
 * filling a field of a dialog that was just opened: otherwise the dialog can take the focus
 * in the middle of `fill()`, so that the text ends up in its first field instead.
 */
export async function waitForOpenDialogs(page: Page): Promise<void> {
  // Wait for the focus rather than the end of the animation: a dialog opened without animation
  // (e.g. the assistant panel) keeps its "mdc-dialog--opening" class.
  // Some dialogs (also the assistant panel) do not take the focus at all,
  // so give up waiting for it after a while.
  await page
    .waitForFunction(
      () => {
        // only the topmost of several stacked dialogs holds the focus
        const dialogs = document.querySelectorAll("mat-dialog-container");
        const topDialog = dialogs[dialogs.length - 1];
        return !topDialog || topDialog.contains(document.activeElement);
      },
      undefined,
      { timeout: 1_000 },
    )
    .catch(() => undefined);
}

/**
 * Scroll everything back to the start before capturing a screenshot:
 * the page, its scroll containers (e.g. the side navigation) and the content of open dialogs.
 *
 * Actions like `fill()` call `scrollIntoViewIfNeeded()`, which can leave the
 * page, a container or a dialog scrolled by a few pixels whenever its content is just slightly
 * larger than the visible area. That stray, timing-dependent offset shifts the whole
 * content and produces flaky screenshot diffs (e.g. `site-settings-edited`,
 * `api-access-create-dialog` and `template-export-related-records`).
 *
 * Other overlays (e.g. the options of a select) keep their scroll position. So does the page itself
 * while an overlay is open: dialogs, selects and menus create a `.cdk-overlay-backdrop`,
 * and scrolling the page could move or close an open panel.
 * Tooltips do not create a backdrop, so lingering tooltips don't block the reset.
 */
async function resetScroll(
  page: Page,
  keepDialogScroll: boolean,
): Promise<void> {
  await page.evaluate((keepDialogScroll) => {
    const overlayOpen = !!document.querySelector(".cdk-overlay-backdrop");
    for (const element of Array.from(document.querySelectorAll("*"))) {
      if (element.scrollTop === 0 && element.scrollLeft === 0) {
        continue;
      }
      if (element === document.documentElement || element === document.body) {
        if (overlayOpen) continue;
      } else if (element.closest(".cdk-overlay-container")) {
        if (keepDialogScroll || !element.closest("mat-dialog-container")) {
          continue;
        }
      }
      element.scrollTo(0, 0);
    }
  }, keepDialogScroll);
}

/**
 * Select one option of a filter dropdown above an entity list.
 *
 * The filters are multi-select autocompletes, so their panel stays open after
 * picking an option — it has to be dismissed by clicking a neutral element
 * before the next filter can be used.
 */
export async function selectFilterOption(
  page: Page,
  filterLabel: string,
  optionLabel: string,
): Promise<void> {
  const field = page.locator("mat-form-field").filter({ hasText: filterLabel });

  // The field holds a display input and a search input, swapping which of the
  // two is hidden depending on whether the dropdown is open.
  await field.locator("input:visible").first().click();
  await page.getByRole("option", { name: optionLabel }).click();

  // The option click already commits the value to the form control, so closing
  // the panel does not revert the selection. Blurring afterwards returns the
  // field to display mode, so it can be used again for the next selection.
  await page.keyboard.press("Escape");
  await field.locator("input:visible").first().blur();
}

/**
 * Read a downloaded CSV and return its data rows, without the header line.
 *
 * Kept deliberately simple: it splits on newlines, so it does not support
 * values that contain line breaks.
 */
export async function readCsvRows(download: Download): Promise<string[]> {
  const stream = await download.createReadStream();
  // decoding in the stream keeps multi-byte characters intact across chunks
  stream.setEncoding("utf-8");

  const chunks: string[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk as string);
  }

  return chunks
    .join("")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .slice(1);
}

/**
 * Wait for all dashboard widgets to finish loading by ensuring no loading indicators are visible.
 * This should be called before taking screenshots of the dashboard to avoid capturing loading states.
 */
export async function waitForDashboardWidgetsToLoad(page: Page): Promise<void> {
  // Wait for all "Loading..." text and spinners to disappear
  await page.waitForFunction(
    () => {
      // Check for "Loading..." text
      const loadingTexts = Array.from(
        document.querySelectorAll(".widget-content .headline"),
      );
      const hasLoadingText = loadingTexts.some((el) =>
        el.textContent?.includes("Loading..."),
      );

      // Check for spinners
      const spinners = document.querySelectorAll(
        ".widget-title mat-spinner, .widget-header mat-spinner",
      );

      return !hasLoadingText && spinners.length === 0;
    },
    { timeout: 10_000 },
  );
}

/**
 * Load the app into `page` and send `entities` to the app to be loaded into the
 * database.
 *
 * If `entities` is undefined, the default demo data is used.
 * `useCase` selects the base config (see `src/assets/base-configs/available-configs.json`).
 */
export async function loadApp(
  page: Page,
  entities?: Entity[],
  { useCase = "all-features" }: { useCase?: string } = {},
) {
  if (entities) {
    await page.addInitScript((data) => {
      window["e2eDemoData"] = data;
    }, serializeEntities(entities));
  }

  await page.goto(`/?useCase=${useCase}`);

  // Setting up the demo system (importing the base config and, without `entities`,
  // generating the default demo data) takes 5-10s on a CI runner shared by two workers.
  // The "Start Exploring" button is located by its container, as its text is translated
  // when the app runs in another language.
  await page.locator(".demo-actions button").click({ timeout: 30_000 });
}

/**
 * Take a collection of entities and serialize them using an
 * `EntitySchemaService`.
 *
 * This implementation is not fully compatible with serialization in the app.
 */
function serializeEntities(entities: Entity[]): unknown[] {
  const injector = Injector.create({
    providers: [
      { provide: ConfigurableEnumService, useValue: undefined },
      { provide: GeoService, useValue: undefined },
      { provide: EntityMapperService, useValue: undefined },
      { provide: EntityActionsService, useValue: undefined },
      { provide: ConfigService, useValue: undefined },
      { provide: EntitySchemaService, useClass: EntitySchemaService },
      { provide: EntityConfigReadyService, useClass: EntityConfigReadyService },
      { provide: EntityConfigService, useClass: EntityConfigService },
      { provide: EntityRegistry, useValue: entityRegistry },
      { provide: DefaultDatatype, useClass: DefaultDatatype, multi: true },
      { provide: DefaultDatatype, useClass: StringDatatype, multi: true },
      { provide: DefaultDatatype, useClass: DateDatatype, multi: true },
      { provide: DefaultDatatype, useClass: DateWithAgeDatatype, multi: true },
      { provide: DefaultDatatype, useClass: DateOnlyDatatype, multi: true },
      { provide: DefaultDatatype, useClass: DateRangeDatatype, multi: true },
      { provide: DefaultDatatype, useClass: LongTextDatatype, multi: true },
      { provide: DefaultDatatype, useClass: NumberDatatype, multi: true },
      {
        provide: DefaultDatatype,
        useClass: ConfigurableEnumDatatype,
        multi: true,
      },
      { provide: DefaultDatatype, useClass: LocationDatatype, multi: true },
      { provide: DefaultDatatype, useClass: EntityDatatype, multi: true },
      {
        provide: DefaultDatatype,
        useClass: EventAttendanceMapDatatype,
        multi: true,
      },
      { provide: DefaultDatatype, useClass: AttendanceDatatype, multi: true },
    ],
  });

  const entitySchemaService = injector.get(EntitySchemaService);
  const entityConfigService = injector.get(EntityConfigService);

  entityConfigService.setupEntities(
    Object.entries(defaultJsonConfig.data).flatMap(([id, config]) => {
      if (id.startsWith("entity:")) {
        return [[id.substring("entity:".length), config as EntityConfig]];
      } else {
        return [];
      }
    }),
  );
  return entities.map(
    (e) => entitySchemaService.transformEntityToDatabaseFormat(e) as unknown,
  );
}
