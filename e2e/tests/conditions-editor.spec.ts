import { argosScreenshot, loadApp, Page, test } from "#e2e/fixtures.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";

const CHILD_NAME = "<CONDITIONS TEST CHILD>";

/**
 * Ripples and transitions started by the last click are still running when a screenshot is taken
 * right away, which makes the result depend on timing. A cancelled animation counts as finished.
 */
async function waitForAnimations(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().endTime !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}

test("The shared conditions editor in conditional colours, matching prefilters and permissions", async ({
  page,
}) => {
  await loadApp(page, [
    ...generateUsers(),
    generateChild({ name: CHILD_NAME }),
  ]);

  await test.step("Conditional colour sections use the shared conditions editor", () =>
    editConditionalColour(page));
  await test.step("The conditions editor combines rows with Any or All", () =>
    combineConditionsWithAny(page));
  await test.step("Matching prefilters use the shared conditions editor", () =>
    editMatchingPrefilter(page));
  await test.step("Permission conditions use the shared conditions editor dialog", () =>
    editPermissionCondition(page));
});

async function editConditionalColour(page: Page) {
  await page.getByRole("navigation").getByText("Schools").click();
  await page.locator("button[mat-icon-button][color='primary']").click();
  await page.getByText("Configure Data Structure").click();
  await page.getByText("General Settings").click();
  await page.getByRole("button", { name: "Add Conditional Color" }).click();

  await page.getByRole("textbox", { name: "Field", exact: true }).click();
  await page.getByRole("option", { name: "Name", exact: true }).click();
  await page.getByRole("combobox", { name: "Condition", exact: true }).click();
  await page.getByRole("option", { name: "is not" }).click();

  await waitForAnimations(page);
  await argosScreenshot(page, "conditional-colour-condition-row");
}

/** continues in the conditional colour of {@link editConditionalColour} */
async function combineConditionsWithAny(page: Page) {
  await page
    .getByRole("button", { name: "Add Condition", exact: true })
    .click();
  await page
    .getByRole("radio", { name: "Any condition matches", exact: true })
    .click();

  await waitForAnimations(page);
  await argosScreenshot(page, "conditions-editor-any-combinator");

  // the config editor hides the main navigation
  await page.getByRole("button", { name: "Cancel" }).click();
}

async function editMatchingPrefilter(page: Page) {
  await page.getByRole("navigation").getByText("Children").click();
  await page.getByRole("cell", { name: CHILD_NAME }).click();
  await page.getByRole("tab", { name: "Education", exact: true }).click();
  await page
    .locator("app-matching-entities button[mat-icon-button]")
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Edit Matching Entities" }).click();

  await page
    .getByRole("button", { name: "Add Condition", exact: true })
    .first()
    .click();

  await waitForAnimations(page);
  await argosScreenshot(page, "matching-prefilter-condition-row");

  // the matching editor hides the main navigation
  await page.getByRole("button", { name: "Cancel" }).click();
}

async function editPermissionCondition(page: Page) {
  await page.getByRole("navigation").getByText("Admin").click();
  await page.getByRole("navigation").getByText("Admin Overview").click();
  await page.getByText("User Management", { exact: true }).click();
  await page.getByText("User Roles & Permissions").click();
  await page.getByRole("cell", { name: "_default" }).click();
  await page.getByRole("button", { name: "Edit" }).click();

  // the demo role already restricts reading the site settings to a condition
  await page
    .getByRole("row", { name: /^Site Settings/ })
    .getByRole("button", { name: "only where…" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Add Condition", exact: true })
    .click();
  await dialog.getByRole("textbox", { name: "Field", exact: true }).click();
  await page.getByRole("option").first().click();
  await dialog
    .getByRole("combobox", { name: "Condition", exact: true })
    .click();
  await page.getByRole("option", { name: "is not" }).click();

  await waitForAnimations(page);
  // the page behind the dialog shifts by a few pixels between runs, so only the dialog is captured
  await argosScreenshot(page, "permission-matrix-condition-dialog", {
    element: dialog,
    fullPage: false,
  });
}
