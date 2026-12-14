import type { Page } from "#e2e/fixtures.js";

/**
 * Open a route of the app without reloading the page (which would reset the demo data).
 * Menu entries come from the config and may be named differently per language
 * or use case, so going by route keeps a screenshot script independent of them.
 *
 * Views defined in the config are under `/c/` (e.g. `/c/child/<id>`),
 * views built into the app at their own path (e.g. `/change-history`).
 */
export async function navigateTo(page: Page, path: string): Promise<void> {
  // let a navigation the app started itself (e.g. after the demo setup) finish first
  await page.waitForLoadState("networkidle");
  await page.evaluate((target) => {
    history.pushState({}, "", target);
    dispatchEvent(new PopStateEvent("popstate", { state: {} }));
  }, path);
  await page.waitForURL((url) => url.pathname === path);
}
