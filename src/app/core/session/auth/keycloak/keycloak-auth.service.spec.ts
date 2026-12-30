import { TestBed } from "@angular/core/testing";
import {
  KeycloakAuthService,
  toTypedKeycloakError,
} from "./keycloak-auth.service";
import { HttpClient } from "@angular/common/http";
import { KeycloakEventTypeLegacy, KeycloakService } from "keycloak-angular";
import { Subject, TimeoutError } from "rxjs";
import { ActivatedRoute } from "@angular/router";
import { RemoteLoginNotAvailableError } from "./remote-login-not-available.error";
import type { Mock } from "vitest";
import { Logging } from "../../../logging/logging.service";
import { ConnectivityError } from "#src/app/utils/backend-errors";

type HttpClientMock = {
  get: Mock;
  post: Mock;
  delete: Mock;
};

type KeycloakEvent = {
  type: KeycloakEventTypeLegacy;
};

type KeycloakServiceMock = {
  updateToken: Mock;
  getToken: Mock;
  login: Mock;
  init: Mock;
  logout: Mock;
  keycloakEvents$: Subject<KeycloakEvent>;
};

/**
 * Check {@link https://jwt.io} to decode the token.
 * Extract:
 * ```json
 * {
 *   "sub": "881ba191-0d27-4dff-9bc4-2c9e561ac900",
 *   "username": "test",
 *   "exp": 1658138259,
 *   "_couchdb.roles": [
 *      "user_app"
 *   ],
 *   ...
 * }
 * ```
 */
const keycloakToken =
  "eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJOTzU3NEpPTmoxWUM0V3VLbEtMN0R0dUdHemJTdEQ3WUFaX3FONUk0WDB3In0.eyJleHAiOjE2NTkxMTI1NjUsImlhdCI6MTY1OTExMjI2NSwianRpIjoiODYwMmJiMDQtZDA2Mi00MjcxLWFlYmMtN2I0MjY3YmY0MDNlIiwiaXNzIjoiaHR0cHM6Ly9rZXljbG9hay10ZXN0LmFhbS1kaWdpdGFsLmNvbTo0NDMvYXV0aC9yZWFsbXMva2V5Y2xvYWstdGVzdCIsImF1ZCI6ImFjY291bnQiLCJzdWIiOiI4ODFiYTE5MS0wZDI3LTRkZmYtOWJjNC0yYzllNTYxYWM5MDAiLCJ0eXAiOiJCZWFyZXIiLCJhenAiOiJhcHAiLCJzZXNzaW9uX3N0YXRlIjoiNTYwMmNhZDgtMjgxNS00YTY5LWFlN2YtZWY2MjVmZjE1ZGUyIiwiYWNyIjoiMSIsImFsbG93ZWQtb3JpZ2lucyI6WyIqIl0sInJlYWxtX2FjY2VzcyI6eyJyb2xlcyI6WyJkZWZhdWx0LXJvbGVzLWtleWNsb2FrLXRlc3QiLCJvZmZsaW5lX2FjY2VzcyIsInVtYV9hdXRob3JpemF0aW9uIl19LCJyZXNvdXJjZV9hY2Nlc3MiOnsiYXBwIjp7InJvbGVzIjpbInVzZXJfYXBwIl19LCJhY2NvdW50Ijp7InJvbGVzIjpbIm1hbmFnZS1hY2NvdW50IiwibWFuYWdlLWFjY291bnQtbGlua3MiLCJ2aWV3LXByb2ZpbGUiXX19LCJzY29wZSI6InByb2ZpbGUgZW1haWwiLCJzaWQiOiI1NjAyY2FkOC0yODE1LTRhNjktYWU3Zi1lZjYyNWZmMTVkZTIiLCJlbWFpbF92ZXJpZmllZCI6ZmFsc2UsIl9jb3VjaGRiLnJvbGVzIjpbInVzZXJfYXBwIl0sInByZWZlcnJlZF91c2VybmFtZSI6InRlc3QiLCJnaXZlbl9uYW1lIjoiIiwiZmFtaWx5X25hbWUiOiIiLCJ1c2VybmFtZSI6InRlc3QifQ.g0Lq8tPN9fdni-tro7xcT4g4Ju-pyFTlYY8hjy-H34jxjkFDh6eTSjmnkof8w6r5TDg7V18k3WMz5Bf4XXt9kJtrVM0nOFq7wY-BSRdvl1TtMpRRkGlEUg5CMxCoyhkpkL1dcYslKlxNw4qwavvcjqYdtL7LU7ezZfs9wcAUV0VB9frxIzhq3WW6eHPBWYdFJFY1H5kl7jI6gtrLEc25tC-8Hpsz12Ey8O1DnsTqS7cXa1gNSGY10xYO9zNhxNfYy_x4uaaVJviT-gq9Bz-LM55H9s7Nz_FT9ETHNBm479jetBwURWLR-QRTwEdgajQWUUBw3l4Ld15q1YUSVSn1Ww";

describe("KeycloakAuthService", () => {
  let service: KeycloakAuthService;
  let mockHttpClient: HttpClientMock;
  let mockKeycloak: KeycloakServiceMock;

  beforeEach(() => {
    mockHttpClient = {
      get: vi.fn(),
      post: vi.fn(),
      delete: vi.fn(),
    };
    mockKeycloak = {
      updateToken: vi.fn(),
      getToken: vi.fn(),
      login: vi.fn(),
      init: vi.fn(),
      logout: vi.fn(),
      keycloakEvents$: new Subject(),
    };
    mockKeycloak.getToken.mockResolvedValue(keycloakToken);
    mockKeycloak.updateToken.mockResolvedValue(true);
    mockKeycloak.init.mockResolvedValue(undefined);
    mockKeycloak.logout.mockResolvedValue(undefined);
    const mockActivatedRoute = { snapshot: { queryParams: {} } };

    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: mockHttpClient },
        { provide: KeycloakService, useValue: mockKeycloak },
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
        KeycloakAuthService,
      ],
    });
    service = TestBed.inject(KeycloakAuthService);
    service["keycloakReady"] = Promise.resolve(true);
  });

  it("should return user object after successful login check", () => {
    return expect(service.login()).resolves.toEqual({
      name: "test",
      id: "881ba191-0d27-4dff-9bc4-2c9e561ac900",
      roles: ["user_app"],
      entityId: "User:test",
      email: undefined,
    });
  });

  it("checkSession should return session when token exists", () => {
    return expect(service.checkSession()).resolves.toEqual({
      name: "test",
      id: "881ba191-0d27-4dff-9bc4-2c9e561ac900",
      roles: ["user_app"],
      entityId: "User:test",
      email: undefined,
    });
  });

  it("checkSession should return null when no token exists", () => {
    mockKeycloak.getToken.mockResolvedValue(null);
    return expect(service.checkSession()).resolves.toBeNull();
  });

  it("should use `sub` if `username` is not available", () => {
    const tokenWithoutUsername =
      "eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJycVB3eFM4U1hXZ2FGOFBDbDZrYWFkVUxOYWQyaEloX21vQjhmTDdUVnJJIn0.eyJleHAiOjE3MDcyMTk0MTgsImlhdCI6MTcwNzIxNTgxOCwiYXV0aF90aW1lIjoxNzA3MjE1MDQxLCJqdGkiOiI0OWZjMjEyZS0wNGMwLTRmOWItOTAwZi1mYmVlYWE5ZGZmZjUiLCJpc3MiOiJodHRwczovL2tleWNsb2FrLmFhbS1kaWdpdGFsLm5ldC9yZWFsbXMvZGV2Iiwic3ViIjoiODQ0MGFkZDAtOTdhOS00M2VkLWFmMGItMTE2YzBmYWI3ZTkwIiwidHlwIjoiQmVhcmVyIiwiYXpwIjoiYXBwIiwibm9uY2UiOiI2N2I5N2U1NS1kMTY2LTQ3YjUtYTE4NC0zZDk1ZmIxMDQxM2UiLCJzZXNzaW9uX3N0YXRlIjoiZDZiYzQ2NTMtNmRmMC00M2NmLTliMWItNjgwODVmYTMyMTAzIiwic2NvcGUiOiJvcGVuaWQgZW1haWwiLCJzaWQiOiJkNmJjNDY1My02ZGYwLTQzY2YtOWIxYi02ODA4NWZhMzIxMDMiLCJlbWFpbF92ZXJpZmllZCI6ZmFsc2UsIl9jb3VjaGRiLnJvbGVzIjpbInVzZXJfYXBwIl19.AK5qz9keozPFwBMl4xtBVt2T42AfkAdSvX5s6kSdZBdjfqnWazi3RB4YmQ-Rfik7z_uUhXayx2i72S557d3fo1G9YttLkormB2vZ-zM0GJeYXlGmG1jLUc8w3cQARdLBTrBsgWSGo2ZnZJ-eExn8UhwG5d5BUCl-IU-KJHB1C5R3sSTgXOpkED4WRaoxPOZORr40W263tHJjjNcPECUOtmpQvY0sGUbKHGWpqgWZNXE_G75DMHd0lEBeE924sIeEZcw0Y6TpjBwJULe89EVeI6sr4qhFKjNfn_2miB1HyOOM3jxUfUngR0ju0dJpm5Jmmcyr0Pah0QiA8OWVPKEZgQ\n";
    mockKeycloak.getToken.mockResolvedValue(tokenWithoutUsername);
    return expect(service.login()).resolves.toEqual({
      name: "8440add0-97a9-43ed-af0b-116c0fab7e90",
      id: "8440add0-97a9-43ed-af0b-116c0fab7e90",
      roles: ["user_app"],
      email: undefined,
    });
  });

  it("should call keycloak for a password reset", () => {
    service.changePassword();

    expect(mockKeycloak.login).toHaveBeenCalledWith(
      expect.objectContaining({ action: "UPDATE_PASSWORD" }),
    );
  });

  it("should add the Bearer token to a request", async () => {
    await service.login();

    const mapHeaders = new Map();
    service.addAuthHeader(mapHeaders);
    expect(mapHeaders.get("Authorization")).toBe(`Bearer ${keycloakToken}`);

    const objHeaders = {};
    service.addAuthHeader(objHeaders);
    expect(objHeaders["Authorization"]).toBe(`Bearer ${keycloakToken}`);
  });

  it("resetKeycloakInit clears the memoised init so the next call re-runs init", async () => {
    await service.login();
    expect(mockKeycloak.init).toHaveBeenCalledTimes(1);

    service.resetKeycloakInit();
    await service.login();

    expect(mockKeycloak.init).toHaveBeenCalledTimes(2);
  });

  it("logout clears cached state and resets init", async () => {
    await service.login();
    mockKeycloak.init.mockClear();

    await service.logout();

    expect(mockKeycloak.logout).toHaveBeenCalled();
    expect(service.accessToken).toBeUndefined();

    // Subsequent login must re-run init since logout reset it.
    await service.login();
    expect(mockKeycloak.init).toHaveBeenCalledTimes(1);
  });

  it("should silently refresh the token (no redirect) when OnTokenExpired fires", async () => {
    vi.useFakeTimers();
    try {
      service.login();
      await vi.advanceTimersByTimeAsync(0);
      expect(mockKeycloak.updateToken).toHaveBeenCalled();

      mockKeycloak.updateToken.mockClear();
      mockKeycloak.getToken.mockClear();
      mockKeycloak.login.mockClear();

      mockKeycloak.keycloakEvents$.next({
        type: KeycloakEventTypeLegacy.OnTokenExpired,
      });
      await vi.advanceTimersByTimeAsync(0);
      // Background refresh, not a full redirect.
      expect(mockKeycloak.updateToken).toHaveBeenCalledWith(30);
      expect(mockKeycloak.getToken).toHaveBeenCalled();
      expect(mockKeycloak.login).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("should retry OnTokenExpired refresh on transient 504 and succeed", async () => {
    vi.useFakeTimers();
    try {
      // Establish an active session first.
      service.login();
      await vi.advanceTimersByTimeAsync(0);
      mockKeycloak.updateToken.mockClear();
      mockKeycloak.login.mockClear();

      const transient = { status: 504 } as any;
      mockKeycloak.updateToken
        .mockRejectedValueOnce(transient)
        .mockResolvedValueOnce(true);

      mockKeycloak.keycloakEvents$.next({
        type: KeycloakEventTypeLegacy.OnTokenExpired,
      });
      // First attempt fails immediately, then 2s backoff before retry.
      await vi.advanceTimersByTimeAsync(2_500);

      expect(mockKeycloak.updateToken).toHaveBeenCalledTimes(2);
      expect(mockKeycloak.login).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not call updateToken() and init() twice concurrently", async () => {
    const sessionPromise1 = service.login();
    const sessionPromise2 = service.login();

    const [session1, session2] = await Promise.all([
      sessionPromise1,
      sessionPromise2,
    ]);
    expect(session1).toBe(session2);

    expect(mockKeycloak.updateToken).toHaveBeenCalledTimes(1);
    expect(mockKeycloak.init).toHaveBeenCalledTimes(1);
  });

  it("should get a new token on login even if keycloak-js considers the current one still valid", async () => {
    await service.checkSession();

    const renewedToken = `header.${btoa(JSON.stringify({ sub: "renewed" }))}.signature`;
    // like keycloak-js with a wrong `timeSkew`: only a forced refresh contacts the server
    mockKeycloak.updateToken.mockImplementation(async (minValidity) => {
      if (minValidity !== -1) return false;
      mockKeycloak.getToken.mockResolvedValue(renewedToken);
      return true;
    });

    await service.login();

    const headers = new Headers();
    service.addAuthHeader(headers);
    expect(headers.get("Authorization")).toBe(`Bearer ${renewedToken}`);
  });

  it("should report login as unavailable if the forced refresh fails but the old token is kept", async () => {
    // KeycloakService catches the failure of keycloak-js and resolves `false`
    mockKeycloak.updateToken.mockResolvedValue(false);

    await expect(service.login()).rejects.toBeInstanceOf(
      RemoteLoginNotAvailableError,
    );
    expect(mockKeycloak.login).not.toHaveBeenCalled();
  });

  it("should open the login page if the forced refresh fails because the session has ended", async () => {
    // keycloak-js drops its token if Keycloak rejects the refresh with a 400
    mockKeycloak.updateToken.mockResolvedValue(false);
    mockKeycloak.getToken.mockResolvedValueOnce(undefined);

    await service.login();

    expect(mockKeycloak.login).toHaveBeenCalledTimes(1);
  });

  describe("limit of forced refreshes", () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
    afterEach(() => vi.useRealTimers());

    const forcedRefreshes = () =>
      mockKeycloak.updateToken.mock.calls.filter(([v]) => v === -1).length;

    it("should force at most two refreshes per minute if the server keeps answering 401", async () => {
      // the first one may only return the outdated token of a refresh already in progress
      await service.login();
      await service.login();
      expect(forcedRefreshes()).toBe(2);

      vi.setSystemTime(Date.now() + 50_000);
      await service.login();
      expect(forcedRefreshes()).toBe(2);

      vi.setSystemTime(Date.now() + 20_000);
      await service.login();
      expect(forcedRefreshes()).toBe(3);
    });

    it("should force a refresh again right after a failed one", async () => {
      mockKeycloak.updateToken.mockResolvedValueOnce(false);

      await expect(service.login()).rejects.toThrow();
      await service.login();

      expect(forcedRefreshes()).toBe(2);
    });
  });

  it("calls keycloak.init() again if it fails", async () => {
    const initError = new Error("init failed");
    mockKeycloak.init.mockRejectedValue(initError);
    await expect(service.login()).rejects.toEqual(initError);

    mockKeycloak.init.mockResolvedValue(undefined);
    await service.login();

    expect(mockKeycloak.init).toHaveBeenCalledTimes(2);
  });

  it("should throw RemoteLoginNotAvailableError when keycloak init times out", async () => {
    const timeoutError = new Error(
      "Timeout when waiting for 3rd party check iframe message.",
    );
    mockKeycloak.init.mockRejectedValue(timeoutError);

    try {
      await service.login();
      throw new Error("Expected login to throw RemoteLoginNotAvailableError");
    } catch (error) {
      expect(error).toBeInstanceOf(RemoteLoginNotAvailableError);
    }
  });

  it("should throw RemoteLoginNotAvailableError on network errors (e.g. Failed to fetch)", async () => {
    const fetchError = new TypeError("Failed to fetch");
    mockKeycloak.init.mockRejectedValue(fetchError);

    await expect(service.login()).rejects.toBeInstanceOf(
      RemoteLoginNotAvailableError,
    );
  });

  it("should throw RemoteLoginNotAvailableError on any error when offline", async () => {
    const originalOnLine = Object.getOwnPropertyDescriptor(
      Navigator.prototype,
      "onLine",
    );
    Object.defineProperty(Navigator.prototype, "onLine", {
      get: () => false,
      configurable: true,
    });

    try {
      const serverError = new Error("Unexpected server error");
      mockKeycloak.init.mockRejectedValue(serverError);

      await expect(service.login()).rejects.toBeInstanceOf(
        RemoteLoginNotAvailableError,
      );
    } finally {
      Object.defineProperty(Navigator.prototype, "onLine", originalOnLine!);
    }
  });

  it("should throw original error for non-network errors when online", async () => {
    const originalOnLine = Object.getOwnPropertyDescriptor(
      Navigator.prototype,
      "onLine",
    );
    Object.defineProperty(Navigator.prototype, "onLine", {
      get: () => true,
      configurable: true,
    });

    try {
      const configError = new Error("Invalid realm configuration");
      mockKeycloak.init.mockRejectedValue(configError);

      await expect(service.login()).rejects.toEqual(configError);
    } finally {
      Object.defineProperty(Navigator.prototype, "onLine", originalOnLine!);
    }
  });

  it("should retry login on a transient 504 from Keycloak and eventually succeed", async () => {
    vi.useFakeTimers();
    try {
      const transient = { status: 504 } as any;
      mockKeycloak.init
        .mockRejectedValueOnce(transient)
        .mockRejectedValueOnce(transient)
        .mockResolvedValueOnce(undefined);

      const promise = service.login();
      // Advance through both backoff delays (1s + 3s).
      await vi.advanceTimersByTimeAsync(5_000);

      await expect(promise).resolves.toEqual(
        expect.objectContaining({ name: "test" }),
      );
      expect(mockKeycloak.init).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should treat a gateway status keycloak nested in a Response as unavailable", async () => {
    vi.useFakeTimers();
    try {
      // the shape keycloak-js actually throws: the status is on `response`,
      // not on the error, and the message never says which status it was
      const gatewayFailure = Object.assign(
        new Error("Server responded with an invalid status."),
        { response: { status: 504, statusText: "Gateway Timeout" } },
      );
      mockKeycloak.init.mockRejectedValue(gatewayFailure);

      const promise = service.login();
      await vi.advanceTimersByTimeAsync(5_000);

      // unavailable rather than a fault to alert on: same treatment as any
      // other gateway failure, and it retried instead of failing outright
      await expect(promise).rejects.toBeInstanceOf(
        RemoteLoginNotAvailableError,
      );
      expect(mockKeycloak.init).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [
      "the OAuth error of a JSON body",
      new Response(
        JSON.stringify({
          error: "invalid_grant",
          error_description: "Code not valid",
        }),
        { status: 400 },
      ),
      {
        responseStatus: 400,
        responseError: "invalid_grant",
        responseErrorDescription: "Code not valid",
      },
    ],
    [
      "a bounded excerpt of a body that is not OAuth error JSON",
      new Response("<html>" + "x".repeat(1_000) + "</html>", { status: 400 }),
      {
        responseStatus: 400,
        responseBody: ("<html>" + "x".repeat(1_000)).slice(0, 300),
      },
    ],
    [
      "that the body could not be read",
      Object.assign(new Response("already read", { status: 400 }), {
        clone: () => {
          throw new TypeError("Response body is already used");
        },
      }),
      { responseStatus: 400, responseBody: "unreadable" },
    ],
  ])(
    "reports %s when keycloak rejects init",
    async (_, response, expectedContext) => {
      const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
      // the shape keycloak-js throws: the unread Response on `response`
      const rejected = Object.assign(
        new Error("Server responded with an invalid status."),
        { response },
      );
      mockKeycloak.init.mockRejectedValue(rejected);

      try {
        await expect(service.checkSession()).rejects.toBe(rejected);

        expect(errorSpy).toHaveBeenCalledWith(
          "Keycloak init failed",
          rejected,
          expect.objectContaining(expectedContext),
        );
      } finally {
        // `Logging` is shared by every spec file in the (non-isolated) worker
        errorSpy.mockRestore();
      }
    },
  );

  it("should restart the login (without reporting it) if the login code from the redirect was already used", async () => {
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    const usedCode = Object.assign(
      new Error("Server responded with an invalid status."),
      {
        response: new Response(
          JSON.stringify({
            error: "invalid_grant",
            error_description: "Code not valid",
          }),
          { status: 400 },
        ),
      },
    );
    mockKeycloak.init
      .mockRejectedValueOnce(usedCode)
      .mockResolvedValueOnce(undefined);

    try {
      await expect(service.checkSession()).resolves.toBeDefined();

      expect(mockKeycloak.init).toHaveBeenCalledTimes(2);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it.each([
    [
      "a gateway status keycloak-js nests in the Response",
      Object.assign(new Error("Server responded with an invalid status."), {
        response: new Response("", { status: 504 }),
      }),
      504,
    ],
    ["a request without a response", { status: 0 }, 0],
    ["a failed fetch", new TypeError("Failed to fetch"), undefined],
    ["the timeout of the operation", new TimeoutError(), undefined],
  ])(
    "converts %s into a ConnectivityError keeping the original as cause",
    (_, failure, status) => {
      const converted = toTypedKeycloakError(failure);

      expect(converted).toBeInstanceOf(ConnectivityError);
      expect(converted).toMatchObject({ status, cause: failure });
    },
  );

  it.each([
    [
      "a response of Keycloak refusing the request",
      Object.assign(new Error("Server responded with an invalid status."), {
        response: new Response("", { status: 400 }),
      }),
    ],
    ["any other error", new Error("Invalid realm configuration")],
  ])("keeps %s as it is", (_, failure) => {
    expect(toTypedKeycloakError(failure)).toBe(failure);
  });

  it("should pass on a converted failure as the cause of RemoteLoginNotAvailableError", async () => {
    const fetchError = new TypeError("Failed to fetch");
    mockKeycloak.init.mockRejectedValue(fetchError);

    const failure = await service.checkSession().catch((err) => err);

    expect(failure).toBeInstanceOf(RemoteLoginNotAvailableError);
    expect(failure.cause).toBeInstanceOf(ConnectivityError);
    expect(failure.cause.cause).toBe(fetchError);
  });

  it("should NOT retry login on a 4xx error", async () => {
    const authError = { status: 401 } as any;
    mockKeycloak.init.mockRejectedValue(authError);

    await expect(service.login()).rejects.toBe(authError);
    expect(mockKeycloak.init).toHaveBeenCalledTimes(1);
  });

  it("should NOT retry checkSession (silent path on initial load)", async () => {
    const transient = { status: 504 } as any;
    mockKeycloak.init.mockRejectedValue(transient);

    await expect(service.checkSession()).rejects.toBeDefined();
    expect(mockKeycloak.init).toHaveBeenCalledTimes(1);
  });

  it.skip("should gracefully handle failed re-authorization", async () => {
    vi.useFakeTimers();
    try {
      // TODO: investigate different updateToken return values in dev and prod setups, see #2318
      service.login();
      await vi.advanceTimersByTimeAsync(0);
      expect(mockKeycloak.updateToken).toHaveBeenCalled();

      mockKeycloak.updateToken.mockClear();
      mockKeycloak.getToken.mockClear();

      mockKeycloak.updateToken.mockResolvedValue(false);
      mockKeycloak.keycloakEvents$.next({
        type: KeycloakEventTypeLegacy.OnTokenExpired,
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(mockKeycloak.updateToken).toHaveBeenCalled();
      // do not getToken if updateToken failed
      expect(mockKeycloak.getToken).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
