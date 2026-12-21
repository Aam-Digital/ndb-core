// first, as it sets up the environment ($localize) the app code imported below needs
import { expect, loadApp, test } from "../_tooling/screenshot-test.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { navigateTo } from "../_tooling/navigation.js";

// The demo config lets the "Center" of a child take the value from the school linked in "Linked School".
// To keep the dialogs to what the article explains, the center of the school (its field "enum dropdown")
// is renamed, and the fields of the school that take their value from the children are left out.

/** the part of the config document that is changed below */
interface ConfigDocument {
  data: Record<
    string,
    { attributes: Record<string, { label?: string; defaultValue?: unknown }> }
  >;
}

// tall enough for the link field and the field that takes its value from the linked record in one image
test.use({ viewport: { width: 1280, height: 900 } });

test("Inheriting a field value from a linked record", async ({
  page,
  label,
  saveScreenshot,
}) => {
  await page.route(
    "**/base-configs/all-features/Config_CONFIG_ENTITY.json",
    async (route) => {
      const response = await route.fetch();
      const config = (await response.json()) as ConfigDocument;
      const school = config.data["entity:School"].attributes;
      school["enumDropdown"].label = "Center";
      delete school["childrenCenter"].defaultValue;
      delete school["enumMulti"].defaultValue;
      await route.fulfill({ response, json: config });
    },
  );
  await loadApp(page, generateUsers());

  await navigateTo(page, "/c/child");
  await page
    .locator("button[mat-icon-button][color='primary']")
    .first()
    .click();
  await page.getByText(label("Configure Data Structure")).click();
  await page.getByText(label("Details View & Fields")).click();

  const field = (name: string) =>
    page.locator(".admin-form-field").filter({ hasText: name }).first();

  await test.step("the link field that is needed", async () => {
    await field("Linked School").evaluate((element) =>
      element.scrollIntoView({ block: "start" }),
    );
    await expect(field("Linked School")).toBeInViewport();
    await expect(field("Center")).toBeInViewport();
    await saveScreenshot("linked-school-field");
  });

  await test.step("the default value of the field", async () => {
    const center = field("Center");
    await center.scrollIntoViewIfNeeded();
    await center.hover();
    await center.getByRole("button", { name: label("Edit Field") }).click();
    const fieldDialog = page.locator("mat-dialog-container");
    await fieldDialog
      .getByRole("tab", { name: label("Advanced Options") })
      .click();
    await expect(
      fieldDialog.getByText(/linked in field "Linked School"/),
    ).toBeVisible();
    await saveScreenshot("inheritance-default-value");

    await fieldDialog
      .getByRole("button", { name: label("Configure"), exact: true })
      .click();
    await expect(page.locator("mat-dialog-container")).toHaveCount(2);
    await saveScreenshot("inheritance-configure-dialog");
  });
});
