// first, as it sets up the environment ($localize) the app code imported below needs
import { expect, loadApp, test } from "../_tooling/screenshot-test.js";
import type { Page } from "../_tooling/screenshot-test.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";
import { TemplateExport } from "#src/app/features/template-export/template-export.entity.js";
import { navigateTo } from "../_tooling/navigation.js";

// The Export API of the server renders the files, which the demo does not have:
// it only needs to report that it is enabled for the "Generate File" dialog to work.

const LETTER_TEMPLATE = "Code of Good Conduct";
const LIST_TEMPLATE = "List of participants";

function demoData() {
  const children = [
    generateChild({ id: "hc-1", name: "Hiranmaya Asan" }),
    generateChild({ id: "hc-2", name: "Asha Kumari" }),
    generateChild({ id: "hc-3", name: "Rahul Sharma" }),
  ];
  const templates = [
    Object.assign(new TemplateExport("hc-letter"), {
      title: LETTER_TEMPLATE,
      description: "A letter that the parents sign for their child",
      applicableForEntityTypes: ["Child"],
      templateFile: "code-of-good-conduct.docx",
      templateId: "hc-letter-template",
      targetFileName: "code_of_good_conduct_{d.name}",
      linkedRecordsLevels: 2,
    }),
    Object.assign(new TemplateExport("hc-list"), {
      title: LIST_TEMPLATE,
      description: "One table with all selected children",
      applicableForEntityTypes: ["Child"],
      templateFile: "list-of-participants.docx",
      templateId: "hc-list-template",
      targetFileName: "list_of_participants",
      arrayReport: true,
    }),
  ];
  return [...generateUsers(), ...children, ...templates];
}

/** Select the template in the open "Generate File" dialog. */
async function selectTemplate(
  page: Page,
  label: (english: string) => string,
  title: string,
) {
  await page.getByPlaceholder(label("Select a file template")).first().click();
  await page.getByRole("option", { name: title }).click();
}

test("Generating files from templates", async ({
  page,
  label,
  saveScreenshot,
}) => {
  await page.route("**/actuator/features", (route) =>
    route.fulfill({ json: { export: { enabled: true } } }),
  );
  await loadApp(page, demoData());

  await test.step("the Field ID of a field", async () => {
    await navigateTo(page, "/admin/entity/Child");
    const nameField = page
      .locator(".admin-form-field")
      .filter({ hasText: "Name" })
      .first();
    await nameField.hover();
    await nameField.getByRole("button", { name: label("Edit Field") }).click();
    const dialog = page.getByRole("dialog");
    // the Field ID, selected as if the reader copies it
    const fieldId = dialog.getByLabel(label("Field ID (readonly)"));
    await expect(fieldId).toHaveValue("name");
    await fieldId.selectText();
    await saveScreenshot("field-id");
    await page.keyboard.press("Escape");
  });

  await test.step("the export template", async () => {
    await navigateTo(page, "/c/admin/template-export/hc-letter");
    await expect(page.getByText(LETTER_TEMPLATE).first()).toBeVisible();
    // tall enough to show the settings for linked and related records
    await page.setViewportSize({ width: 1280, height: 1000 });
    await saveScreenshot("export-template");
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step("generate a file for one record", async () => {
    await navigateTo(page, "/c/child/hc-1");
    await page.getByRole("button", { name: label("More actions") }).click();
    await page.getByRole("menuitem", { name: label("Generate File") }).click();
    await selectTemplate(page, label, LETTER_TEMPLATE);
    await expect(page.getByRole("radio", { name: label("PDF") })).toBeVisible();
    await saveScreenshot("generate-file");
    await page.keyboard.press("Escape");
  });

  await test.step("generate files for several records", async () => {
    await navigateTo(page, "/c/child");
    // the menu button of a list has no accessible name (as in e2e/tests/bulk-operations.spec.ts)
    await page.locator("button[mat-icon-button][color='primary']").click();
    await page.getByRole("menuitem", { name: label("Bulk Actions") }).click();
    for (const name of ["Hiranmaya Asan", "Asha Kumari", "Rahul Sharma"]) {
      await page
        .locator("app-entities-table tbody tr")
        .filter({ hasText: name })
        .click();
    }
    // the label of the field (longer in some languages) lies over the input
    await page
      .locator("app-entity-bulk-actions")
      .getByText(label("Select Bulk Action"), { exact: true })
      .click();
    await page.getByRole("option", { name: label("Generate File") }).click();
    await selectTemplate(page, label, LETTER_TEMPLATE);
    await expect(
      page.getByText(label("Multiple records"), { exact: true }),
    ).toBeVisible();
    await saveScreenshot("generate-files-several-records");
  });
});
