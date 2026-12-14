// first, as it sets up the environment ($localize) the app code imported below needs
import { expect, loadApp, test } from "../_tooling/screenshot-test.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";
import { createEntityOfType } from "#src/app/core/demo-data/create-entity-of-type.js";
import {
  type StubAuditDoc,
  stubAuditBackend,
} from "#e2e/audit-backend-stub.js";
import { navigateTo } from "../_tooling/navigation.js";

/**
 * The Change Log needs the audit database of the server, which the demo does not have.
 * These records stand in for it (as in e2e/tests/change-history.spec.ts).
 * The dates lie shortly before the fixed "today" of the e2e setup (2025-01-23).
 */
/** ids of the users who made the changes */
const ADMIN = "demo-admin";
const PRIYA = "priya";
/** a record that only the change history still knows */
const DELETED_CHILD = "Child:cl-gone";

const AUDIT_DOCS: StubAuditDoc[] = [
  audit(DELETED_CHILD, "delete", "2025-01-06T09:12:00Z", ADMIN),
  audit("School:cl-school", "update", "2025-01-09T14:30:00Z", PRIYA, {
    name: ["Hillside School", "Hillside Primary School"],
  }),
  audit("Child:cl-1", "update", "2025-01-13T10:05:00Z", ADMIN, {
    phone: ["0123 456", "0456 789"],
  }),
  // a "create" record holds the whole new record
  audit("Child:cl-2", "create", "2025-01-15T08:45:00Z", PRIYA, [
    { name: "Asha K", phone: "" },
  ]),
  audit("Child:cl-old", "delete", "2025-01-20T16:20:00Z", PRIYA),
  // an "update" record holds a jsondiffpatch delta: { field: [before, after] }
  audit("Child:cl-2", "update", "2025-01-21T11:00:00Z", ADMIN, {
    name: ["Asha K", "Asha Kumari"],
    phone: ["", "0987 654"],
  }),
];

function audit(
  entityId: string,
  operation: "create" | "update" | "delete",
  timestamp: string,
  userId: string,
  diff?: unknown,
): StubAuditDoc {
  return {
    _id: `AuditRecord:${entityId}:${timestamp}:1-x`,
    entityId,
    operation,
    timestamp,
    // the author as the id of their user record, so the app shows their name
    user: { name: `User:${userId}` },
    diff,
  };
}

function demoData() {
  const priya = createEntityOfType("User", PRIYA);
  priya["name"] = PRIYA;
  const school = createEntityOfType("School", "cl-school");
  school["name"] = "Hillside Primary School";
  const asha = generateChild({ id: "cl-2", name: "Asha Kumari" });
  asha["phone"] = "0987 654";
  asha.created = { at: new Date("2025-01-15T08:45:00Z"), by: `User:${PRIYA}` };
  asha.updated = {
    at: new Date("2025-01-21T11:00:00Z"),
    by: `User:${ADMIN}`,
  };
  return [
    ...generateUsers(),
    priya,
    generateChild({ id: "cl-1", name: "Rahul Sharma" }),
    asha,
    school,
  ];
}

test("Change Log", async ({ page, label, saveScreenshot }) => {
  await stubAuditBackend(page, AUDIT_DOCS);
  await loadApp(page, demoData());

  await test.step("dialog of one record", async () => {
    await navigateTo(page, "/c/child/cl-2");
    await page.getByRole("button", { name: label("More actions") }).click();
    await page
      .getByRole("menuitem", { name: label("View change log") })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("mat-expansion-panel-header").first().click();
    await expect(dialog.getByText("Asha K", { exact: true })).toBeVisible();
    await saveScreenshot("change-log-record-dialog");
    await page.keyboard.press("Escape");
  });

  await test.step("all changes", async () => {
    await navigateTo(page, "/change-history");
    await expect(
      page.getByRole("row").filter({ hasText: DELETED_CHILD }),
    ).toBeVisible();
    await saveScreenshot("change-log-admin-list");
  });

  await test.step("deleted records", async () => {
    await page.getByRole("textbox", { name: label("Action") }).click();
    await page.getByRole("option", { name: label("Deleted") }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Rahul Sharma")).toHaveCount(0);
    await expect(
      page.getByRole("row").filter({ hasText: DELETED_CHILD }),
    ).toBeVisible();
    await saveScreenshot("change-log-deleted-records");
  });
});
