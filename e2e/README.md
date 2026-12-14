# End-to-end tests

End-to-end tests run the app in the browser using browser-local database. We use
[Playwright][] as the testing framework.

The tests expect the app on `http://localhost:4200`. Serve a build there, as CI
does, rather than the `npm start` dev server:

```bash
npx ng build --configuration=development
npx serve dist -p 4200 --single
```

Then run the tests from the terminal or start the [Playwright UI]:

```bash
npm run e2e
npm run e2e -- --ui
```

To debug test runs you can use Playwright’s [Trace Viewer]. On CI traces for
all test runs are uploaded as artifacts. On the page of a workflow run you can
find them in “Artifacts” section.

## Accessibility

The tests benefit from an [accessible][] application. An accesible app make
tests easier to write, easier to understand, and less flaky.

When implementing custom components, ensure they are accessible. The simplest
approach is to use Angular Material components and standard HTML elements, which
provide good accessibility by default. For custom needs, incorporate [ARIA][]
markup.

[accessible]: https://developer.mozilla.org/en-US/docs/Web/Accessibility
[ARIA]: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA

## Writing tests

- Review [Best Practices](https://playwright.dev/docs/best-practices) from the
  Playwright documentation.

- Keep the number of stand-alone tests to a minimum: the initial `loadApp()` is
  expensive, so prefer adding a new check as an additional step to an existing
  scenario.

  A scenario seeds the data of all its steps in one `loadApp()` and runs each
  step as a named function in a `test.step()`, so that the test reads as a list
  of phases and the report shows which one failed (e.g. `todos.spec.ts`). A step
  closes the dialogs and full-screen editors it opened (they hide the main
  navigation), unless the next step continues there, which that step's doc
  comment then says.

- A new larger feature (a new user flow, not a small change to an existing one) gets an
  e2e scenario for its main path. Keep the number of scenarios and screenshots small: every
  one adds to the run time and to the visual review, so cover the edge cases in unit tests.

- Import from `#e2e/fixtures.js` instead of `@playwright/test` (enforced by ESLint):

  ```typescript
  import { argosScreenshot, expect, loadApp, test } from "#e2e/fixtures.js";
  ```

  This prepares the application properly and loads it in the browser. The file
  also provides helpers such as `selectFilterOption()` (entity list filters),
  `readCsvRows()` (downloaded exports), `waitForDashboardWidgetsToLoad()` and
  `waitForOpenDialogs()`. Call the latter before filling a field of a dialog that was just opened:
  the dialog moves the focus to its first field only after its opening animation, which can
  send the text of `fill()` into the wrong field.

- Prefer actions over expectations. Instead of the following

  ```typescript
  const someButton = page.getByLabel("...");
  await expect(someButton).toBeVisible();
  await someButton.click();
  ```

  write

  ```typescript
  await page.getByLabel("...").click();
  ```

- Use accessibility-based locators, in descending preference
  - [`getByLabel("Name")`](https://playwright.dev/docs/locators#locate-by-label)
  - [`getByTitle("Edit")`](https://playwright.dev/docs/locators#locate-by-title)
  - [`getByPlaceholder("Search...")`](https://playwright.dev/docs/locators#locate-by-placeholder)
  - [`getByRole("button", { name: "Save" })`](https://playwright.dev/docs/locators#locate-by-role)
  - [`getByText("Dashboard")`](https://playwright.dev/docs/locators#locate-by-text)

  Avoid CSS-based locators. If necessary, adjust the accessibility properties in
  HTML templates so that the desired elements can be located.
  Exception: Angular Material form fields, see below.

- Avoid navigation with `page.goto()`. Instead, click on the links that lead you
  to the desired page. This avoids reloading the app which is slow.

  ```typescript
  await page.getByRole("navigation").getByText("Dashboard").click();
  ```

### Test data

`loadApp(page, entities?)` loads the app with the given entities in its
database, or with the default demo data if you omit them. Create the entities
with the standalone `generate*()` functions of the demo data generators (e.g.
`generateUsers()`, `generateChild()`, `generateNote()`, `generateTodo()`,
`generateActivity()`) and use `faker` (from `#src/app/core/demo-data/faker.js`)
for randomized fields. `loadApp(page, entities, { useCase })` sets up another base
config than "all-features" (see `src/assets/base-configs/available-configs.json`).

`faker` is seeded, and reseeded before every test, so a test gets the same data
in every run, whichever tests ran before it in the same worker. Keep it that way,
because a screenshot of different data shows up as a change in Argos:

- take random values only from `faker`, never from `Math.random()`,
- give entities that you create directly (e.g. `new Todo()`) a fixed id (`new Todo("e2e-my-task")`) or one
  from `faker.string.uuid()`, so that lists show records with equal sort values in the same order.

The clock is mocked to a fixed date. Use `E2E_REF_DATE` from
`#e2e/fixtures.js` (`"2025-01-23"`) for date-dependent logic. Dates are
displayed as `dd.MM.yyyy`.

Give fixtures semantic names (`childToAdd`, `childToKeep`, `childToRemove`,
`userToAssign`) and use titles in angle brackets (e.g. `"<COACHING CLASS>"`)
to tell them apart from demo data.

```typescript
import { range } from "lodash-es";
import { argosScreenshot, expect, loadApp, test } from "#e2e/fixtures.js";
import { faker } from "#src/app/core/demo-data/faker.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";
import { generateNote } from "#src/app/child-dev-project/notes/demo-data/demo-note-generator.service.js";

test("Dashboard shows correct counts", async ({ page }) => {
  const users = generateUsers();
  const children = range(5).map(() => generateChild());
  const notes = range(3).map(() =>
    generateNote({
      child: faker.helpers.arrayElement(children),
      author: faker.helpers.arrayElement(users),
      date: faker.date.recent({ days: 10 }),
    }),
  );

  await loadApp(page, [...users, ...children, ...notes]);

  await page.getByRole("navigation").getByText("Dashboard").click();
  await expect(page.getByText("5 Children")).toBeVisible();
});
```

### Console errors

A test fails if the app logs an error to the browser console (`console.error`,
e.g. through `Logging.error()`) or throws an uncaught exception, even if all of
its assertions pass. Many regressions only show up as such logged errors. The
failure message lists the errors.

- Errors expected in every run are allowed in `KNOWN_CONSOLE_ERRORS` in
  `e2e/fixtures.ts`. Keep that list short, add a comment with the reason (and an
  issue link) to each entry.
- If a test triggers an error deliberately, allow it for the tests of that file
  or `describe` block with a pattern:

  ```typescript
  test.use({ allowedConsoleErrors: [/Could not load the file/] });
  ```

Images from external hosts (e.g. map tiles) are replaced by an empty image, and
the request for the translations of version 0.0.0 (never published) gets a 404
right away, so the tests don't depend on these servers. A route that a test
registers itself with `page.route()` takes precedence.

The mocked clock replaces `Date`; the fixture makes sure that subclasses like
`DateWithAge` still create instances of the subclass.

### Angular Material quirks

- **Form fields:** floating labels are _not_ found by `getByLabel()`, because
  Playwright does not resolve their `aria-labelledby` wiring. Use the
  `mat-form-field`'s id instead, which is always `entity-field__<fieldId>`
  (the field's schema key):

  ```typescript
  await page.locator("#entity-field__subject").getByRole("textbox").fill("My Task");
  await page.locator("#entity-field__relatedEntities").locator(".fa-caret-down").click();
  ```

- **Options with checkboxes** (multi-select): check them with
  `{ checked: true }`, not `{ selected: true }`:

  ```typescript
  await page.getByRole("option", { name: child.name }).getByRole("checkbox", { checked: true });
  ```

- **Dialogs:** records open in a popup when `clickMode: "popup-details"` is
  configured. Scope locators to `page.getByRole("dialog")` and close it with
  `page.locator("button.overlay-close-button")`. The list behind an open dialog
  is `aria-hidden`, so close the dialog before querying table rows or cells.
  Dialogs also close automatically when the router navigates (e.g. a click on
  a side-nav item).
- **Buttons inside a `mat-form-field`** (e.g. "Complete Task") can have their
  clicks intercepted by the form field wrapper. Use `click({ force: true })`.

## Visual regression screenshots

Screenshots are captured only when either the CI or SCREENSHOT environment
variables are set. They are uploaded to Argos for comparison only when an
`ARGOS_TOKEN` is available, which on CI happens only in the "Final Review"
label flow. Regular PR pushes run the e2e tests without uploading screenshots.

Take screenshots after completing actions and verifying expectations:

```typescript
await someButton.click();
await expect(page.getByText("Content created")).toBeVisible();
await argosScreenshot(page, "content-created");
```

This approach captures the app in a stable state rather than during transitions.

The `argosScreenshot()` function waits for page stabilization before capturing.
It waits for open dialogs to finish opening, lets scroll containers of the main content
(e.g. on the "Configure Data Structure" admin page) grow to their full height for the screenshot,
so that the full page screenshot shows their whole content, scrolls the page, its scroll containers and
open dialogs back to the start (pass `keepDialogScroll: true` for a screenshot that deliberately
shows a lower part of a dialog), hides tooltips and skips CSS transitions.
For a full page screenshot of a page taller than the viewport, it makes the viewport as tall as the
page before capturing (and restores it afterwards). Otherwise Chromium would enlarge the viewport only
during the capture, and the app could still be reacting to that resize (e.g. shifting the content next
to the side navigation) while the screenshot is taken.
Use [`aria-busy=true`][aria-busy] on loading elements to help ensure screenshots
are taken only when the UI is ready. On the dashboard, call
`await waitForDashboardWidgetsToLoad(page)` before taking a screenshot.

Visual differences between test runs may occur even when no actual changes
exist. Adjust sensitivity to minor variations using the [`threshold`
option](https://argos-ci.com/docs/playwright#argosscreenshotpage-name-options)
in `argosScreenshot()`. Set a default threshold with `argos upload
--threshold=...`

[aria-busy]: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-busy
[Playwright]: https://playwright.dev/
[Playwright UI]: https://playwright.dev/docs/test-ui-mode
[Trace Viewer]: https://playwright.dev/docs/trace-viewer
