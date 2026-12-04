import {
  BOOTSTRAP_RELOAD_KEY,
  LOAD_FAILED_MESSAGE_ID,
  markBootstrapSucceeded,
  recoverFromCodeLoadFailure,
} from "./bootstrap-failure";

describe("bootstrap-failure", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.removeItem(BOOTSTRAP_RELOAD_KEY);
    document.getElementById(LOAD_FAILED_MESSAGE_ID)?.remove();
  });

  it("reloads once and shows a message with a reload button if the start fails again", () => {
    const reload = vi.fn();

    expect(recoverFromCodeLoadFailure(reload)).toBe("reloading");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(document.getElementById(LOAD_FAILED_MESSAGE_ID)).toBeNull();

    expect(recoverFromCodeLoadFailure(reload)).toBe("failed-after-reload");
    expect(reload).toHaveBeenCalledTimes(1);
    const message = document.getElementById(LOAD_FAILED_MESSAGE_ID);
    expect(message?.textContent).toContain("Could not load the app");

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
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const reload = vi.fn();

    expect(recoverFromCodeLoadFailure(reload)).toBe("failed-without-reload");
    expect(reload).not.toHaveBeenCalled();
    expect(document.getElementById(LOAD_FAILED_MESSAGE_ID)).not.toBeNull();
  });
});
