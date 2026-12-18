import { HttpErrorResponse } from "@angular/common/http";
import { Logging } from "#src/app/core/logging/logging.service";
import { toTypedHttpError } from "#src/app/utils/typed-http-error.interceptor";
import { errorMessageOf, logRequestError } from "./request-error";

/** A request to a module of the backend (see typedHttpErrorInterceptor). */
const apiRequest = { method: "POST", url: "/api/v1/admin/api-client" };

describe("request-error", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [
      "a network failure",
      new HttpErrorResponse({ status: 0 }),
      "Could not connect to the server",
    ],
    [
      "a failure the backend explains",
      new HttpErrorResponse({
        status: 400,
        error: {
          errorCode: "INVALID_NAME",
          errorMessage:
            "The name of an API client must have 1 to 100 characters",
        },
      }),
      "must have 1 to 100 characters",
    ],
    [
      "an unexplained failure",
      new HttpErrorResponse({ status: 500 }),
      "contact support",
    ],
  ])("explains %s to the user", (_, error, expectedMessage) => {
    // as the backend's response reaches the caller (see typedHttpErrorInterceptor)
    expect(errorMessageOf(toTypedHttpError(error, apiRequest))).toContain(
      expectedMessage,
    );
  });

  it.each<[number, "debug" | "warn"]>([
    [0, "debug"],
    [404, "debug"],
    [409, "debug"],
    [500, "warn"],
    [502, "warn"],
  ])("logs a failed request with status %s as %s", (status, expectedLevel) => {
    const debug = vi.spyOn(Logging, "debug").mockImplementation(() => {});
    const warn = vi.spyOn(Logging, "warn").mockImplementation(() => {});

    logRequestError(
      "failed",
      toTypedHttpError(new HttpErrorResponse({ status }), apiRequest),
    );

    expect(debug).toHaveBeenCalledTimes(expectedLevel === "debug" ? 1 : 0);
    expect(warn).toHaveBeenCalledTimes(expectedLevel === "warn" ? 1 : 0);
  });
});
