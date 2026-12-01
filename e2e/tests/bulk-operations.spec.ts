import { range } from "lodash-es";

import {
  argosScreenshot,
  expect,
  loadApp,
  type Page,
  selectFilterOption,
  test,
} from "#e2e/fixtures.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";
import { createEntityOfType } from "#src/app/core/demo-data/create-entity-of-type.js";

// Center enum values from configurable-enums.json (id: label)
const CENTER_ALIPORE = { id: "C1", label: "Alipore" };
const CENTER_TOLLYGUNGE = { id: "C2", label: "Tollygunge" };
const CENTER_BARABAZAR = { id: "C3", label: "Barabazar" };

/** Enter the bulk-actions mode of the current list via its "additional actions" menu. */
async function enterBulkMode(page: Page) {
  await page.locator("button[mat-icon-button][color='primary']").click();
  await page.getByRole("menuitem", { name: "Bulk Actions" }).click();
}

async function selectRows(page: Page, names: string[]) {
  for (const name of names) {
    await page
      .locator("app-entities-table tbody tr")
      .filter({ hasText: name })
      .click();
  }
}

async function chooseBulkAction(page: Page, action: string) {
  await page
    .locator("app-entity-bulk-actions")
    .locator("input")
    .first()
    .click();
  await page.getByRole("option", { name: action }).click();
}

/** Pick the field to update in the open bulk edit dialog. */
async function chooseBulkEditField(page: Page, property: string) {
  await page
    .getByRole("dialog")
    .locator("mat-form-field")
    .filter({ hasText: "Property to update" })
    .locator("input")
    .first()
    .click();
  await page.getByRole("option", { name: property, exact: true }).click();
}

/**
 * Open the children list anew, so that filters, sorting and selection of an earlier step don't carry over,
 * and show only the records whose name contains the given text (the list holds the records of all steps).
 */
async function openChildrenList(page: Page, nameFilter?: string) {
  await page.getByRole("navigation").getByText("Dashboard").click();
  await page.getByRole("navigation").getByText("Children").click();
  if (nameFilter) {
    await page.getByPlaceholder("e.g. name, age").fill(nameFilter);
  }
}

function assignCenter(
  child: ReturnType<typeof generateChild>,
  center: { id: string; label: string },
) {
  (child as unknown as { center: { id: string; label: string } }).center =
    center;
}

/**
 * 14 children in Alipore, so filtering by that center still leaves two pages
 * (page size 10). Their names run opposite to their projectNumber — the column
 * the list sorts by initially — so sorting by "Name" visibly reorders them.
 */
const BULK_NAMES = range(1, 15).map(
  (i) => `Bulk ${String(i).padStart(2, "0")}`,
);

/** Default page size of the list paginator. */
const PAGE_SIZE = 10;

const NEW_PROJECT_NUMBER = "BE-EDITED-001";
const BULK_EDIT_SCHOOL_NAME = "<BULK EDIT SCHOOL>";
const MERGE_SCHOOL_NAME = "<MERGE SCHOOL>";
const CHILD_A_NAME = "<MERGE CHILD A>";
const CHILD_B_NAME = "<MERGE CHILD B>";
const ARCHIVE_CHILD_A_NAME = "<ARCHIVE CHILD A>";
const ARCHIVE_CHILD_B_NAME = "<ARCHIVE CHILD B>";

test("Bulk actions on selected records", async ({ page }) => {
  const users = generateUsers();

  const children = BULK_NAMES.map((name, i) => {
    const child = generateChild({
      name,
      id: `B${String(BULK_NAMES.length - i).padStart(2, "0")}`,
    });
    assignCenter(child, CENTER_ALIPORE);
    return child;
  });
  // Records excluded by the Center filter of the selection step.
  const otherCenterChildren = range(4).map((i) => {
    const child = generateChild({ name: `Other Center ${i}`, id: `O${i}` });
    assignCenter(child, CENTER_TOLLYGUNGE);
    return child;
  });

  const c1 = generateChild({ name: "BulkEdit Child A" });
  const c2 = generateChild({ name: "BulkEdit Child B" });
  const c3 = generateChild({ name: "BulkEdit Child C" });
  // In the all-features config, the school collects the centers of its children ("enum multi").
  const school = createEntityOfType("School", "bulk-edit-school");
  Object.assign(school, {
    name: BULK_EDIT_SCHOOL_NAME,
    enumMulti: [CENTER_TOLLYGUNGE],
  });
  for (const child of [c1, c2]) {
    Object.assign(child, { linkedSchool: school.getId() });
  }

  const childA = generateChild({ name: CHILD_A_NAME });
  const childB = generateChild({ name: CHILD_B_NAME });
  const archiveChildA = generateChild({ name: ARCHIVE_CHILD_A_NAME });
  const archiveChildB = generateChild({ name: ARCHIVE_CHILD_B_NAME });

  // the records of the other steps stay out of Alipore, which the selection step counts
  for (const child of [
    c1,
    c2,
    c3,
    childA,
    childB,
    archiveChildA,
    archiveChildB,
  ]) {
    assignCenter(child, CENTER_TOLLYGUNGE);
  }

  // the school of the discarded child collects its center, which the merge takes away
  const mergeSchool = createEntityOfType("School", "merge-school");
  Object.assign(mergeSchool, {
    name: MERGE_SCHOOL_NAME,
    enumMulti: [CENTER_BARABAZAR],
  });
  Object.assign(childB, { linkedSchool: mergeSchool.getId() });
  assignCenter(childB, CENTER_BARABAZAR);

  await loadApp(page, [
    mergeSchool,
    ...users,
    ...children,
    ...otherCenterChildren,
    c1,
    c2,
    c3,
    school,
    childA,
    childB,
    archiveChildA,
    archiveChildB,
  ]);

  await test.step("Bulk selection follows the rendered order through sorting, filtering and pagination", async () => {
    await openChildrenList(page);
    await expect(page.locator("app-entities-table")).toBeVisible();

    const rows = page.locator("app-entities-table tbody tr");
    const nameCells = page.locator("app-entities-table td.mat-column-name");
    const paginatorRange = page.locator(".mat-mdc-paginator-range-label");
    const headerCheckbox = page
      .locator("app-entities-table mat-checkbox")
      .first();
    const nameHeader = page.getByRole("columnheader", { name: "Name" });

    /** Select the first three rows of the current page by shift-clicking. */
    async function shiftSelectFirstThreeRows() {
      await rows.nth(0).click();
      await expect(rows.nth(0).locator("mat-checkbox input")).toBeChecked();
      await rows.nth(2).click({ modifiers: ["Shift"] });

      for (const index of [0, 1, 2]) {
        await expect(
          rows.nth(index).locator("mat-checkbox input"),
        ).toBeChecked();
      }
    }

    /**
     * Unselect everything, from any starting state. The header checkbox only
     * clears when it is fully checked, so a partial selection has to be turned
     * into a complete one first.
     */
    async function clearSelection() {
      const headerInput = headerCheckbox.locator("input");
      if (!(await headerInput.isChecked())) {
        await headerCheckbox.click();
        await expect(headerInput).toBeChecked();
      }

      await headerCheckbox.click();
      await expect(rows.nth(0).locator("mat-checkbox input")).not.toBeChecked();
    }

    await enterBulkMode(page);
    await expect(headerCheckbox).toBeVisible();

    // 1. In the list's initial order.
    await shiftSelectFirstThreeRows();
    await clearSelection();

    // 2. After sorting, where the rendered order differs from the order the
    //    records were loaded in.
    await nameHeader.click();
    await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");

    await shiftSelectFirstThreeRows();
    await argosScreenshot(page, "bulk-selection-range-sorted");
    await clearSelection();

    // 3. On a second page of a filtered result, where the rows are neither the
    //    first ones nor in the order the records were loaded in.
    await selectFilterOption(page, "Center", CENTER_ALIPORE.label);
    await expect(paginatorRange).toHaveText(/^\s*1 - 10 of 14\s*$/);

    await page.getByRole("button", { name: "Next page" }).click();
    await expect(nameCells).toHaveText(BULK_NAMES.slice(PAGE_SIZE));

    await shiftSelectFirstThreeRows();
    await expect(rows.nth(3).locator("mat-checkbox input")).not.toBeChecked();

    await clearSelection();

    // "Select all" covers the whole filtered result, not just the visible page.
    await headerCheckbox.click();
    await expect(rows).toHaveCount(BULK_NAMES.length - PAGE_SIZE);
    for (let index = 0; index < BULK_NAMES.length - PAGE_SIZE; index++) {
      await expect(rows.nth(index).locator("mat-checkbox input")).toBeChecked();
    }

    await page.getByRole("button", { name: "Prev page" }).click();
    await expect(rows).toHaveCount(PAGE_SIZE);
    for (let index = 0; index < PAGE_SIZE; index++) {
      await expect(rows.nth(index).locator("mat-checkbox input")).toBeChecked();
    }

    // Clear the selection and pick just the first two records of page 2.
    await clearSelection();
    await page.getByRole("button", { name: "Next page" }).click();
    await rows.nth(0).click();
    await rows.nth(1).click();

    // Bulk-editing them out of the active filter must update the filtered result
    // and the paginator resets to page 1
    await chooseBulkAction(page, "Bulk Edit");

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await chooseBulkEditField(page, "Center");

    // the enum field renders as chips; its dropdown opens via the caret suffix
    await dialog.locator("#entity-field__center .fa-caret-down").click();
    await page
      .getByRole("option", { name: CENTER_TOLLYGUNGE.label, exact: true })
      .click();

    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).not.toBeVisible();

    await expect(paginatorRange).toHaveText(/^\s*1 - 10 of 12\s*$/, {
      timeout: 10_000,
    });
    await expect(nameCells).toHaveText(BULK_NAMES.slice(0, PAGE_SIZE));
  });

  await test.step("Bulk-edit a field across selected records", async () => {
    await openChildrenList(page, "BulkEdit");
    await enterBulkMode(page);
    await selectRows(page, [
      "BulkEdit Child A",
      "BulkEdit Child B",
      "BulkEdit Child C",
    ]);
    await chooseBulkAction(page, "Bulk Edit");

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await chooseBulkEditField(page, "Project Number");

    // The value form for the selected field appears — fill the new value.
    await dialog
      .locator("#entity-field__projectNumber")
      .getByRole("textbox")
      .fill(NEW_PROJECT_NUMBER);

    await argosScreenshot(page, "bulk-edit-dialog");

    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).not.toBeVisible();

    // All three children now show the new Project Number in the list.
    await expect(page.locator("app-entities-table tbody tr")).toHaveCount(3, {
      timeout: 10_000,
    });

    // Open one of the edited children to verify the new value persisted.
    await page.getByRole("cell", { name: "BulkEdit Child A" }).click();
    await expect(
      page.locator("#entity-field__projectNumber").getByRole("textbox"),
    ).toHaveValue(NEW_PROJECT_NUMBER);
  });

  await test.step("Bulk-editing a field that other records collect offers to update them, in one dialog for all edited records", async () => {
    async function bulkEditCenter(
      names: string[],
      center: { label: string },
    ): Promise<void> {
      await openChildrenList(page, "BulkEdit");
      await enterBulkMode(page);
      await selectRows(page, names);
      await chooseBulkAction(page, "Bulk Edit");
      await chooseBulkEditField(page, "Center");
      const dialog = page.getByRole("dialog");
      await dialog.locator("#entity-field__center .fa-caret-down").click();
      await page
        .getByRole("option", { name: center.label, exact: true })
        .click();
      await dialog.getByRole("button", { name: "Save" }).click();
    }
    async function openSchool(): Promise<void> {
      await page.getByRole("navigation").getByText("Schools").click();
      await page.getByRole("cell", { name: BULK_EDIT_SCHOOL_NAME }).click();
    }

    await bulkEditCenter(
      ["BulkEdit Child A", "BulkEdit Child B"],
      CENTER_BARABAZAR,
    );
    const updateDialog = page.getByRole("dialog", {
      name: /Update related records/,
    });
    await expect(updateDialog).toContainText("Triggered by 2 Children");
    const schoolRow = updateDialog
      .getByRole("row")
      .filter({ hasText: BULK_EDIT_SCHOOL_NAME });
    await expect(schoolRow).toHaveCount(1);
    await expect(schoolRow.locator("#entity-field__enumMulti")).toContainText(
      CENTER_BARABAZAR.label,
    );
    // the change of each edited record, only rendered when expanded (a bulk edit can change many records)
    await expect(updateDialog).not.toContainText("BulkEdit Child B");
    await updateDialog.getByText("Triggered by 2 Children").click();
    await expect(updateDialog).toContainText("BulkEdit Child B");
    // only the dialog, as the records behind it have random values
    await argosScreenshot(page, "bulk-edit-update-related-records", {
      element: updateDialog,
      fullPage: false,
    });

    await updateDialog
      .getByRole("button", { name: "Update related records", exact: true })
      .click();
    await expect(updateDialog).not.toBeVisible();
    await expect(page.getByText("2 Children edited")).toBeVisible();
    await openSchool();
    const schoolCenters = page.locator("#entity-field__enumMulti");
    await expect(schoolCenters).toContainText(CENTER_BARABAZAR.label);

    // undo also reverts the related records that were updated (right away, as the message closes itself after a few seconds)
    await bulkEditCenter(["BulkEdit Child A"], CENTER_ALIPORE);
    await updateDialog
      .getByRole("button", { name: "Update related records", exact: true })
      .click();
    await expect(page.getByText('"BulkEdit Child A" edited')).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await openSchool();
    await expect(schoolCenters).toContainText(CENTER_BARABAZAR.label);
    await expect(schoolCenters).not.toContainText(CENTER_ALIPORE.label);
  });

  await test.step("Bulk-merge two records combines them into one", async () => {
    await openChildrenList(page, "<MERGE CHILD");
    await enterBulkMode(page);
    await selectRows(page, [CHILD_A_NAME, CHILD_B_NAME]);
    await chooseBulkAction(page, "Merge");

    // The merge preview dialog opens.
    const mergeDialog = page.getByRole("dialog");
    await expect(mergeDialog.getByText("Merge Preview")).toBeVisible();
    await argosScreenshot(page, "bulk-merge-dialog");

    // Confirm the merge.
    await mergeDialog
      .getByRole("button", { name: "Merge", exact: true })
      .click();

    // Confirmation dialog "Are you sure you want to merge this?" appears.
    const confirmDialog = page.getByRole("dialog");
    await expect(
      confirmDialog.getByRole("heading", {
        name: /Are you sure you want to merge/,
      }),
    ).toBeVisible();
    await confirmDialog.getByRole("button", { name: "Yes" }).click();

    // the school of the discarded child is offered for update, with the discarded child as "removed"
    const updateDialog = page.getByRole("dialog", {
      name: /Update related records/,
    });
    await expect(
      updateDialog.getByRole("row").filter({ hasText: MERGE_SCHOOL_NAME }),
    ).toHaveCount(1);
    // several changed records of a group are only listed when it is expanded
    const severalTriggers = updateDialog.getByText(/Triggered by/);
    if ((await severalTriggers.count()) > 0) {
      await severalTriggers.first().click();
    }
    await expect(updateDialog).toContainText("(removed)");
    await updateDialog
      .getByRole("button", { name: "Update related records", exact: true })
      .click();
    await expect(updateDialog).not.toBeVisible();

    // After merge: only one of the two source rows remains in the list.
    // The merged record keeps the id of the first entity (childA), so by default
    // the surviving row shows CHILD_A_NAME and CHILD_B_NAME is gone.
    await expect(
      page.getByRole("cell", { name: CHILD_B_NAME }),
    ).not.toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("cell", { name: CHILD_A_NAME })).toBeVisible();
  });

  await test.step("Bulk-archive selected records hides them from the default list", async () => {
    // Enter bulk-actions mode directly from the list, without ever opening any
    // entity's details view first — "Archive" must be available as a bulk action.
    await openChildrenList(page, "<ARCHIVE CHILD");
    await enterBulkMode(page);
    await selectRows(page, [ARCHIVE_CHILD_A_NAME, ARCHIVE_CHILD_B_NAME]);
    await chooseBulkAction(page, "Archive");

    // A snackbar confirms the bulk archive.
    await expect(page.getByText(/2 Children archived/)).toBeVisible();
    await argosScreenshot(page, "bulk-archive-confirmation");

    // Both records are hidden from the default (active-only) list.
    await expect(
      page.getByRole("cell", { name: ARCHIVE_CHILD_A_NAME }),
    ).not.toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByRole("cell", { name: ARCHIVE_CHILD_B_NAME }),
    ).not.toBeVisible();
  });
});
