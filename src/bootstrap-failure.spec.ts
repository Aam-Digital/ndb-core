import {
  BOOTSTRAP_RELOAD_KEY,
  LOAD_FAILED_MESSAGE_ID,
  markBootstrapSucceeded,
  recoverFromCodeLoadFailure,
} from "./bootstrap-failure";
import { createFakeStorage } from "#src/app/utils/test-utils/fake-storage";

describe("bootstrap-failure", () => {
  beforeEach(() => {
    vi.stubGlobal("sessionStorage", createFakeStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelector("app-root")?.remove();
    document.getElementById(LOAD_FAILED_MESSAGE_ID)?.remove();
  });

  it("reloads once and replaces the loading screen with a message and reload button if the start fails again", () => {
    const appRoot = document.createElement("app-root");
    appRoot.innerHTML = "<p>... is loading.</p>";
    document.body.append(appRoot);
    const reload = vi.fn();

    expect(recoverFromCodeLoadFailure(reload)).toBe("reloading");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(document.getElementById(LOAD_FAILED_MESSAGE_ID)).toBeNull();

    expect(recoverFromCodeLoadFailure(reload)).toBe("failed-after-reload");
    expect(reload).toHaveBeenCalledTimes(1);
    const message = document.getElementById(LOAD_FAILED_MESSAGE_ID);
    expect(message?.textContent).toContain("Could not load the app");
    expect(message?.parentElement).toBe(appRoot);
    expect(appRoot.textContent).not.toContain("is loading");

    message?.querySelector("button")?.click();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("reloads again after a start succeeded in between", () => {
    const reload = vi.fn();
    recoverFromCodeLoadFailure(reload);

    markBootstrapSucceeded();

    expect(recoverFromCodeLoadFailure(reload)).toBe("reloading");
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("shows the message instead of reloading when the session storage is blocked", () => {
    const blockedStorage = createFakeStorage();
    blockedStorage.setItem = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.stubGlobal("sessionStorage", blockedStorage);
    const reload = vi.fn();

    expect(recoverFromCodeLoadFailure(reload)).toBe("failed-without-reload");
    expect(reload).not.toHaveBeenCalled();
    expect(document.getElementById(LOAD_FAILED_MESSAGE_ID)).not.toBeNull();
  });
});
