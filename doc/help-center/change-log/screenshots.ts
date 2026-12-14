// first, as it sets up the environment ($localize) the app code imported below needs
import { expect, loadApp, Page, test } from "../_tooling/screenshot-test.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";
import { createEntityOfType } from "#src/app/core/demo-data/create-entity-of-type.js";
import { navigateTo } from "../_tooling/navigation.js";

/**
 * The Change Log needs the audit database of the server, which the demo does not have.
 * These records stand in for it (same approach as e2e/tests/change-history.spec.ts).
 * The dates lie shortly before the fixed "today" of the e2e setup (2025-01-23).
 */
const AUDIT_DOCS = [
  audit("Child:cl-gone", "delete", "2025-01-06T09:12:00Z", "demo-admin"),
  audit("School:cl-school", "update", "2025-01-09T14:30:00Z", "priya", {
    name: ["Hillside School", "Hillside Primary School"],
  }),
  audit("Child:cl-1", "update", "2025-01-13T10:05:00Z", "demo-admin", {
    phone: ["0123 456", "0456 789"],
  }),
  // a "create" record holds the whole new record
  audit("Child:cl-2", "create", "2025-01-15T08:45:00Z", "priya", [
    { name: "Asha K", phone: "" },
  ]),
  audit("Child:cl-old", "delete", "2025-01-20T16:20:00Z", "priya"),
  // an "update" record holds a jsondiffpatch delta: { field: [before, after] }
  audit("Child:cl-2", "update", "2025-01-21T11:00:00Z", "demo-admin", {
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
) {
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

/** Respond to the audit database requests of the Change Log page and dialog. */
async function stubAuditBackend(page: Page) {
  await page.route("**/db/_features", (route) =>
    route.fulfill({ json: { audit: { enabled: true } } }),
  );
  await page.route("**/db/app-audit/_index", (route) =>
    route.fulfill({ json: { result: "created" } }),
  );
  // the Change Log page: a Mango query, of which only the "operation" filter is applied here
  await page.route("**/db/app-audit/_find", (route) => {
    const query = route.request().postDataJSON() as {
      selector?: Record<string, unknown>;
    };
    const selector = flattenSelector(query.selector);
    const docs = AUDIT_DOCS.filter(
      (doc) =>
        (selector.timestamp as { $exists?: boolean })?.$exists !== false &&
        (typeof selector.operation !== "string" ||
          doc.operation === selector.operation),
    ).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return route.fulfill({ json: { docs, bookmark: "stub-end" } });
  });
  // the dialog of one record: all records with the id prefix of that record
  await page.route("**/db/app-audit/_all_docs*", (route) => {
    const startkey = JSON.parse(
      new URL(route.request().url()).searchParams.get("startkey") ?? '""',
    ) as string;
    const rows = AUDIT_DOCS.filter((doc) => doc._id.startsWith(startkey)).map(
      (doc) => ({
        id: doc._id,
        key: doc._id,
        value: { rev: "1-x" },
        doc: { ...doc, _rev: "1-x" },
      }),
    );
    return route.fulfill({
      json: { total_rows: rows.length, offset: 0, rows },
    });
  });
}

/** The filter bar nests each condition in its own `$and` branch. */
function flattenSelector(selector: Record<string, unknown> = {}) {
  const flat: Record<string, unknown> = {};
  const visit = ({ $and, ...conditions }: Record<string, unknown>) => {
    Object.assign(flat, conditions);
    (($and as Record<string, unknown>[]) ?? []).forEach(visit);
  };
  visit(selector);
  return flat;
}

function demoData() {
  const priya = createEntityOfType("User", "priya");
  priya["name"] = "priya";
  const school = createEntityOfType("School", "cl-school");
  school["name"] = "Hillside Primary School";
  const asha = generateChild({ id: "cl-2", name: "Asha Kumari" });
  asha["phone"] = "0987 654";
  asha.created = { at: new Date("2025-01-15T08:45:00Z"), by: "User:priya" };
  asha.updated = {
    at: new Date("2025-01-21T11:00:00Z"),
    by: "User:demo-admin",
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
  await stubAuditBackend(page);
  await loadApp(page, demoData());

  await test.step("dialog of one record", async () => {
    await navigateTo(page, "/c/child/cl-2");
    await page.getByRole("button", { name: label("More actions") }).click();
    await page
      .getByRole("menuitem", { name: label("View change log") })
      .click();
    await page
      .getByRole("dialog")
      .locator("mat-expansion-panel-header")
      .first()
      .click();
    await saveScreenshot("change-log-record-dialog");
    await page.keyboard.press("Escape");
  });

  await test.step("all changes", async () => {
    await navigateTo(page, "/change-history");
    await expect(page.getByText("Rahul Sharma").first()).toBeVisible();
    await saveScreenshot("change-log-admin-list");
  });

  await test.step("deleted records", async () => {
    await page.getByRole("textbox", { name: label("Action") }).click();
    await page.getByRole("option", { name: label("Deleted") }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Rahul Sharma")).toHaveCount(0);
    await saveScreenshot("change-log-deleted-records");
  });
});
