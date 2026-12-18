import {
  argosScreenshot,
  Page,
  expect,
  loadApp,
  test,
  waitForOpenDialogs,
} from "#e2e/fixtures.js";

test("Power BI: update the data of a dashboard", async ({ page }) => {
  // the page needs an admin who also manages credentials, and the backend's Power BI module
  await page.addInitScript(() => {
    window["e2eUserRoles"] = ["account_manager"];
  });
  let refreshState: Record<string, string> = {
    status: "COMPLETED",
    startTime: "2025-01-22T10:00:00Z",
    endTime: "2025-01-22T10:00:10Z",
  };
  await page.route("**/actuator/features", (route) =>
    route.fulfill({ json: { powerbi: { enabled: true } } }),
  );
  await page.route("**/api/v1/powerbi/dashboard", (route) =>
    route.fulfill({ json: [{ key: "results", name: "Programme results" }] }),
  );
  await page.route("**/api/v1/powerbi/dashboard/results/refresh", (route) => {
    if (route.request().method() === "POST") {
      // the backend answers `RUNNING` if the update takes longer than it waits
      refreshState = { status: "RUNNING", startTime: "2025-01-23T09:00:00Z" };
    }
    return route.fulfill({ json: refreshState });
  });
  await page.route("**/api/v1/admin/powerbi/settings", (route) =>
    route.fulfill({
      json: {
        tenantId: "tenant-1",
        clientId: "client-1",
        clientSecretConfigured: true,
        dashboards: [
          {
            key: "results",
            name: "Programme results",
            workspaceId: "workspace-1",
            datasetId: "dataset-1",
          },
        ],
      },
    }),
  );

  await loadApp(page, []);

  await test.step("The page lists the dashboards with their latest update", () =>
    showDashboards(page));
  await test.step("An update can be started and shows as running", () =>
    startUpdate(page));
  await test.step("The settings show the stored connection", () =>
    openSettings(page));
});

/** Needs the admin area, so it is reached through the settings menu. */
async function showDashboards(page: Page) {
  await page.getByText("Settings", { exact: true }).click();
  await page.getByText("Export and Backups", { exact: true }).click();
  await page.getByText("Power BI Dashboards", { exact: true }).click();
  await expect(page.getByText("Programme results")).toBeVisible();
  await expect(page.getByText(/^Updated /)).toBeVisible();
  await argosScreenshot(page, "powerbi-list");
}

/** Continues on the page of the previous step. */
async function startUpdate(page: Page) {
  await page.getByRole("button", { name: "Update dashboard data" }).click();
  await expect(page.getByText(/^Updating… since/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Update dashboard data" }),
  ).toBeDisabled();
}

/** Continues on the page of the previous step. */
async function openSettings(page: Page) {
  await page
    .locator("app-powerbi-refresh-list")
    .getByRole("button", { name: "Settings" })
    .click();
  await waitForOpenDialogs(page);
  await expect(page.getByLabel("Tenant ID")).toHaveValue("tenant-1");
}
