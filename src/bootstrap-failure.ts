/**
 * Recovery from a start of the app that failed because a part of its code did
 * not load (e.g. a chunk on an unreliable mobile connection).
 *
 * Like the other `bootstrap-*.ts` files, this must not import anything from
 * `src/app/`: it runs when the application code may not be available.
 */

/**
 * sessionStorage key set before the automatic reload after a failed start,
 * so that a start failing again does not reload in a loop.
 */
export const BOOTSTRAP_RELOAD_KEY = "__BOOTSTRAP_RELOADED";

/** id of the message shown when the app could not be loaded, see {@link showLoadFailedMessage} */
export const LOAD_FAILED_MESSAGE_ID = "app-load-failed-message";

/**
 * Handle a start that failed because app code did not load: reload the page
 * once (a fresh document fetches the code again, a failed module import is not
 * retried within the same page by all browsers), and if that start fails as
 * well, tell the user instead of leaving a page that seems to load forever.
 *
 * @returns what was done: `"reloading"` (the failure need not be reported),
 *   else whether the failed start already followed the automatic reload
 */
export function recoverFromCodeLoadFailure(
  reload: () => void = () => location.reload(),
): CodeLoadRecovery {
  const reloadedBefore = wasReloaded();
  if (!reloadedBefore && rememberReload()) {
    reload();
    return "reloading";
  }
  // the reload button starts over, with an automatic reload again
  forgetReload();
  showLoadFailedMessage(reload);
  return reloadedBefore ? "failed-after-reload" : "failed-without-reload";
}

/** Result of {@link recoverFromCodeLoadFailure} */
export type CodeLoadRecovery =
  "reloading" | "failed-after-reload" | "failed-without-reload";

function wasReloaded(): boolean {
  try {
    return !!sessionStorage.getItem(BOOTSTRAP_RELOAD_KEY);
  } catch {
    return false;
  }
}

/** @returns false if the flag cannot be stored (storage blocked), so a reload could loop */
function rememberReload(): boolean {
  try {
    sessionStorage.setItem(BOOTSTRAP_RELOAD_KEY, "true");
    return true;
  } catch {
    return false;
  }
}

/**
 * Mark the start as successful, so that a later failed start in this browser
 * tab gets its automatic reload again.
 */
export function markBootstrapSucceeded() {
  forgetReload();
}

function forgetReload() {
  try {
    sessionStorage.removeItem(BOOTSTRAP_RELOAD_KEY);
  } catch {
    // storage blocked: no flag was stored either
  }
}

/**
 * Replace the static loading screen (`index.html`) with a message and a reload button.
 *
 * The text is English only, like the rest of the loading screen:
 * translations may not have loaded at this point.
 */
function showLoadFailedMessage(reload: () => void) {
  if (document.getElementById(LOAD_FAILED_MESSAGE_ID)) {
    return;
  }
  const container = document.createElement("div");
  container.id = LOAD_FAILED_MESSAGE_ID;
  container.style.textAlign = "center";
  container.style.margin = "2em";

  const heading = document.createElement("h1");
  heading.style.color = "#ff9800";
  heading.textContent = "Aam Digital";

  const text = document.createElement("p");
  text.textContent =
    "Could not load the app. Please check your internet connection and reload the page.";

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Reload";
  button.style.fontSize = "1em";
  button.style.padding = "0.5em 1.5em";
  button.addEventListener("click", () => reload());

  container.append(heading, text, button);

  const root = document.querySelector("app-root");
  if (root) {
    root.replaceChildren(container);
  } else {
    document.body.prepend(container);
  }
}
