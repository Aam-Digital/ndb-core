import { inject, Injectable } from "@angular/core";
import { memoize } from "lodash-es";
import { SessionInfo } from "../session-info";
import { KeycloakEventTypeLegacy, KeycloakService } from "keycloak-angular";
import { Logging } from "../../../logging/logging.service";
import { Entity } from "../../../entity/model/entity";
import { ParsedJWT, parseJwt } from "../../session-utils";
import { RemoteLoginNotAvailableError } from "./remote-login-not-available.error";
import { KeycloakUserDto } from "../../../user/user-admin-service/keycloak-user-dto";
import { ActivatedRoute } from "@angular/router";
import { ThirdPartyAuthenticationService } from "../../../../features/third-party-authentication/third-party-authentication.service";
import { reuseFirstAsync } from "#src/app/utils/reuse-first-async";
import {
  CONNECTIVITY_ERROR_STATUS,
  isFailedFetch,
} from "#src/app/utils/backend-response";
import { isConnectivityError } from "../../../logging/error-classification";
import { ConnectivityError } from "#src/app/utils/backend-errors";
import {
  defer,
  firstValueFrom,
  Observable,
  Subscription,
  throwError,
  timer,
  TimeoutError,
} from "rxjs";
import { catchError, retry, timeout } from "rxjs/operators";
import { LOCAL_STORAGE_TOKEN } from "../../../../utils/di-tokens";

/**
 * Hard upper bound on individual Keycloak network operations
 * (init, token refresh). Picked well above expected RTT but short enough
 * that a hung proxy/upstream surfaces a clear failure to the user.
 */
const KEYCLOAK_OPERATION_TIMEOUT_MS = 15_000;

/** Backoff schedule for explicit user-initiated login retries. */
const LOGIN_RETRY_DELAYS_MS = [1_000, 3_000];

/**
 * Backoff schedule for *background* token refreshes (OnTokenExpired).
 * Kept short — if the background refresh keeps failing, the next API
 * call's 401 will trigger an explicit login, so there is no point
 * retrying for many seconds and stalling the user's request.
 */
const TOKEN_REFRESH_RETRY_DELAYS_MS = [2_000, 5_000];

/**
 * Minimum remaining lifetime (in seconds) requested when refreshing the
 * token in the background. Matches keycloak-js's `updateToken(minValidity)`
 * argument.
 */
const TOKEN_MIN_VALIDITY_SECONDS = 30;

/** Makes keycloak-js's `updateToken(minValidity)` refresh without checking the token's expiry. */
const FORCE_TOKEN_REFRESH = -1;

/**
 * Limit of forced refreshes, as the server also answers 401 for reasons
 * that a new token does not fix (e.g. missing permissions).
 *
 * Two, because keycloak-js lets a forced refresh join one already in progress. If the device
 * slept during that one, its token has expired on arrival and only the next refresh helps.
 */
const MAX_FORCED_REFRESHES = 2;
const FORCED_REFRESH_LIMIT_WINDOW_MS = 60_000;

/**
 * What a failed Keycloak operation can say about itself beyond its message.
 *
 * `keycloak-js` reports every rejected response as
 * `Server responded with an invalid status.` and attaches the whole `Response`
 * as `NetworkError.response` rather than lifting the status out of it - so the
 * report names neither which status it was nor which endpoint refused, and the
 * error cannot be told apart from any other by reading it.
 *
 * The status alone does not say why Keycloak refused (e.g. a 400 from the token
 * endpoint can be an expired, reused or mismatched code), so the response body
 * is read as well: the OAuth `error` / `error_description` if it is JSON, or a
 * short excerpt otherwise (e.g. an HTML error page from a proxy in front).
 *
 * Passed as log context rather than interpolated into the message, so that all
 * occurrences stay one issue in remote monitoring (see `core/logging/README.md`)
 * while the details are one click away in the event's data.
 */
async function keycloakFailureContext(
  err: any,
): Promise<Record<string, unknown>> {
  // also of a failure converted into a ConnectivityError (see toTypedKeycloakError)
  const response = err?.response ?? err?.cause?.response;
  const status = response?.status;
  if (typeof status !== "number") {
    // the library also rejects for reasons that never reached the server
    return { responseStatus: "none" };
  }
  return {
    responseStatus: status,
    responseStatusText: response.statusText,
    ...(await readResponseBody(response)),
  };
}

/** Upper bound for reading an error response body, so logging never stalls a login. */
const RESPONSE_BODY_READ_TIMEOUT_MS = 2_000;

/** Length of the excerpt kept from a response body that is not OAuth error JSON. */
const RESPONSE_BODY_EXCERPT_LENGTH = 300;

/**
 * Best-effort read of a failed response's body for diagnostics.
 * Never throws: a body that cannot be read only means less detail in the report.
 */
async function readResponseBody(
  response: Response,
): Promise<Record<string, unknown>> {
  let text: string;
  try {
    // keycloak-js rejects before reading the body, so it is normally unread;
    // clone anyway so this never consumes it for anyone else
    text = await firstValueFrom(
      defer(() => response.clone().text()).pipe(
        timeout({ each: RESPONSE_BODY_READ_TIMEOUT_MS }),
      ),
    );
  } catch {
    return { responseBody: "unreadable" };
  }

  try {
    const body = JSON.parse(text);
    if (typeof body?.error === "string") {
      return {
        responseError: body.error,
        responseErrorDescription: body.error_description,
      };
    }
  } catch {
    // not JSON - fall through to the excerpt
  }
  return { responseBody: text.slice(0, RESPONSE_BODY_EXCERPT_LENGTH) };
}

/**
 * Run a keycloak-js network operation, bounded by {@link KEYCLOAK_OPERATION_TIMEOUT_MS},
 * and convert its failure where it enters the app (see {@link toTypedKeycloakError}).
 */
function keycloakOperation<T>(operation: () => Promise<T>): Observable<T> {
  return defer(operation).pipe(
    timeout({ each: KEYCLOAK_OPERATION_TIMEOUT_MS }),
    catchError((err) => throwError(() => toTypedKeycloakError(err))),
  );
}

/**
 * The error of a failed keycloak-js operation: a {@link ConnectivityError} (with
 * the original as `cause`) if Keycloak could not be reached - no response or a
 * gateway status, a failed `fetch`, or our timeout for the operation.
 * Any other error (e.g. a 400 for a login code no longer valid) is returned as it is.
 */
export function toTypedKeycloakError(err: any): unknown {
  // keycloak-js hands on the whole `Response` instead of lifting the status out of it
  const status = err?.response?.status ?? err?.status;
  if (
    CONNECTIVITY_ERROR_STATUS.has(status) ||
    err instanceof TimeoutError ||
    isFailedFetch(err)
  ) {
    return new ConnectivityError("Failed to fetch from Keycloak", {
      status: typeof status === "number" ? status : undefined,
      cause: err,
    });
  }
  return err;
}

/**
 * Check whether an error is a retryable network/connectivity error,
 * including keycloak-specific transient failures.
 */
function isRetryableNetworkError(err: any): boolean {
  if (isConnectivityError(err)) return true;
  const message = `${err?.message ?? ""} ${err?.toString?.() ?? ""}`;
  return message.includes(
    "Timeout when waiting for 3rd party check iframe message.",
  );
}

/**
 * Handles the remote session with keycloak
 */
@Injectable()
export class KeycloakAuthService {
  private readonly localStorage = inject(LOCAL_STORAGE_TOKEN);
  static readonly LAST_AUTH_KEY = "LAST_REMOTE_LOGIN";
  accessToken?: string;

  private keycloak = inject(KeycloakService);
  private activatedRoute = inject(ActivatedRoute);
  private thirdPartyAuthService = inject(ThirdPartyAuthenticationService);

  private keycloakEventsSub?: Subscription;

  /** Start times of recent successful forced refreshes (see {@link forceTokenRefresh}). */
  private forcedRefreshes: number[] = [];

  /**
   * Check for an existing SSO session without redirecting to Keycloak.
   * Returns the session info if already authenticated, or null if not.
   *
   * Intentionally does NOT retry on transient errors: this runs silently on
   * page load and the user is already waiting on the spinner. Failing fast
   * lets the login form render quickly; a retry happens implicitly when the
   * user clicks "Log in".
   */
  checkSession = reuseFirstAsync(() => this.getSession());

  private async getSession(minValidity?: number): Promise<SessionInfo | null> {
    await this.initKeycloak();

    let refreshed: boolean;
    try {
      refreshed = await firstValueFrom(
        keycloakOperation(() => this.keycloak.updateToken(minValidity)),
      );
    } catch (err) {
      if (this.isOfflineOrUnavailableError(err)) {
        Logging.debug(
          "Keycloak updateToken failed (offline/unavailable)",
          err,
          await keycloakFailureContext(err),
        );
        throw new RemoteLoginNotAvailableError(err);
      }
      throw err;
    }
    const token = await this.keycloak.getToken();
    if (!token) {
      return null;
    }
    if (minValidity === FORCE_TOKEN_REFRESH && !refreshed) {
      // KeycloakService resolves `false` instead of rejecting if the refresh failed
      throw new RemoteLoginNotAvailableError();
    }

    return this.processToken(token);
  }

  /**
   * Get the session with a new token, whatever keycloak-js thinks about the current one:
   * after a 401 its expiry check cannot be trusted, as it may count an expired token
   * as valid if the device slept during the previous refresh.
   *
   * Limited to {@link MAX_FORCED_REFRESHES} per {@link FORCED_REFRESH_LIMIT_WINDOW_MS}.
   */
  private async forceTokenRefresh(): Promise<SessionInfo | null> {
    const now = Date.now();
    this.forcedRefreshes = this.forcedRefreshes.filter(
      // a start time in the future means that the device clock was set back
      (start) => start <= now && now - start < FORCED_REFRESH_LIMIT_WINDOW_MS,
    );
    if (this.forcedRefreshes.length >= MAX_FORCED_REFRESHES) {
      return this.getSession();
    }

    const session = await this.getSession(FORCE_TOKEN_REFRESH);
    this.forcedRefreshes.push(now);
    return session;
  }

  /**
   * Check for an existing session or forward to the keycloak login page.
   * Retries on transient network errors (5xx / timeout / abort) since this
   * is invoked by an explicit user action and a single transient failure
   * shouldn't push the user back to the offline fallback.
   */
  login = reuseFirstAsync(async (): Promise<SessionInfo> =>
    firstValueFrom(
      defer(() => this.loginOnce()).pipe(
        retry({
          count: LOGIN_RETRY_DELAYS_MS.length,
          delay: (err, retryCount) => {
            const retryable =
              isRetryableNetworkError(err) ||
              (err instanceof RemoteLoginNotAvailableError &&
                isRetryableNetworkError(err.cause));
            if (!retryable) return throwError(() => err);
            const delayMs =
              LOGIN_RETRY_DELAYS_MS[retryCount - 1] ??
              LOGIN_RETRY_DELAYS_MS[LOGIN_RETRY_DELAYS_MS.length - 1];
            Logging.debug(
              `Keycloak login attempt ${retryCount} failed; retrying in ${delayMs}ms`,
              err,
            );
            return timer(delayMs);
          },
          resetOnSuccess: true,
        }),
      ),
    ),
  );

  private async loginOnce(): Promise<SessionInfo> {
    const existing = await this.forceTokenRefresh();
    if (existing) {
      return existing;
    }

    // Forward to the keycloak login page.
    await this.keycloak.login({
      redirectUri: location.href,
      ...this.thirdPartyAuthService.initSessionParams(this.activatedRoute),
    });
    const token = await this.keycloak.getToken();

    return this.processToken(token);
  }

  private initKeycloak = memoize(async () => {
    try {
      await this.runKeycloakInit().catch(async (err) => {
        const context = await keycloakFailureContext(err);
        if (context["responseError"] !== "invalid_grant") {
          throw err;
        }
        // The login code from the redirect was already used or has expired (e.g. the page
        // was reloaded or opened via the back button right after logging in).
        // keycloak-js has already removed it from the URL, so a fresh init restarts the
        // login (check-sso) instead of failing.
        Logging.debug(
          "Keycloak login code no longer valid, restarting login",
          err,
          context,
        );
        await this.runKeycloakInit();
      });
    } catch (err) {
      if (this.isOfflineOrUnavailableError(err)) {
        Logging.debug(
          "Keycloak init failed (offline/unavailable)",
          err,
          await keycloakFailureContext(err),
        );
        err = new RemoteLoginNotAvailableError(err);
      } else {
        Logging.error(
          "Keycloak init failed",
          err,
          await keycloakFailureContext(err),
        );
      }

      this.initKeycloak.cache.clear();
      throw err;
    }

    // Silently refresh expiring tokens in the background. We deliberately
    // do NOT fall back to a full keycloak.login() redirect here: that would
    // yank the user out of whatever they were doing the moment a transient
    // 504 from the proxy disrupted a refresh. If the silent refresh keeps
    // failing, the next authenticated request will hit a 401 and the
    // existing 401-retry path will then explicitly call login().
    this.keycloakEventsSub?.unsubscribe();
    this.keycloakEventsSub = this.keycloak.keycloakEvents$.subscribe(
      (event) => {
        if (event.type == KeycloakEventTypeLegacy.OnTokenExpired) {
          this.refreshKeycloakToken()
            .then(() => this.cacheCurrentToken())
            .catch((err) =>
              Logging.debug(
                "automatic token refresh failed; will re-auth on next 401",
                err,
              ),
            );
        }
      },
    );
  });

  private runKeycloakInit(): Promise<unknown> {
    return firstValueFrom(
      keycloakOperation(() =>
        this.keycloak.init({
          config: window.location.origin + "/assets/keycloak.json",
          initOptions: {
            onLoad: "check-sso",
            silentCheckSsoRedirectUri:
              window.location.origin + "/assets/silent-check-sso.html",
          },
          // GitHub API rejects if non GitHub bearer token is present
          shouldAddToken: ({ url }) => !url.includes("api.github.com"),
        }),
      ),
    );
  }

  /**
   * Silently refresh the Keycloak access token if it expires within
   * {@link TOKEN_MIN_VALIDITY_SECONDS}. Bounded by the same per-operation
   * timeout as init/login and retried on transient network errors so a
   * single 504 from the proxy doesn't disrupt an active session.
   */
  private refreshKeycloakToken(): Promise<boolean> {
    return firstValueFrom(
      keycloakOperation(() =>
        this.keycloak.updateToken(TOKEN_MIN_VALIDITY_SECONDS),
      ).pipe(
        retry({
          count: TOKEN_REFRESH_RETRY_DELAYS_MS.length,
          delay: (err, retryCount) => {
            if (!isRetryableNetworkError(err)) return throwError(() => err);
            const delayMs =
              TOKEN_REFRESH_RETRY_DELAYS_MS[retryCount - 1] ??
              TOKEN_REFRESH_RETRY_DELAYS_MS[
                TOKEN_REFRESH_RETRY_DELAYS_MS.length - 1
              ];
            Logging.debug(
              `Token refresh attempt ${retryCount} failed; retrying in ${delayMs}ms`,
              err,
            );
            return timer(delayMs);
          },
          resetOnSuccess: true,
        }),
      ),
    );
  }

  private async cacheCurrentToken(): Promise<void> {
    const token = await this.keycloak.getToken();
    if (token) {
      this.accessToken = token;
    }
  }

  private isOfflineOrUnavailableError(err: any): boolean {
    // All retryable network errors (gateway statuses / timeout / fetch failures,
    // see toTypedKeycloakError) also count as "unavailable" so they map to
    // RemoteLoginNotAvailableError instead of spamming Sentry.
    if (isRetryableNetworkError(err)) {
      return true;
    }
    return !navigator.onLine;
  }

  private processToken(token: string): SessionInfo {
    if (!token) {
      throw new Error("No token received from Keycloak");
    }

    this.accessToken = token;
    this.logSuccessfulAuth();
    const parsedToken: ParsedJWT = parseJwt(this.accessToken);

    const sessionInfo: SessionInfo = {
      name: parsedToken.username ?? parsedToken.sub,
      id: parsedToken.sub,

      // TODO: access from resource_access.app.roles and also resource_access.realm-management.roles === manage-users ?
      roles: parsedToken["_couchdb.roles"],
      email: parsedToken.email,
      realmManagementRoles:
        parsedToken.resource_access?.["realm-management"]?.roles,
    };

    if (parsedToken.username) {
      sessionInfo.entityId = parsedToken.username.includes(":")
        ? parsedToken.username
        : // fallback for legacy config: manually add "User" entity prefix
          Entity.createPrefixedId("User", parsedToken.username);
    } else {
      Logging.debug(
        `User not linked with an entity (userId: ${sessionInfo.id} | ${sessionInfo.name})`,
      );
    }

    if (parsedToken.email) {
      sessionInfo.email = parsedToken.email;
    }

    return sessionInfo;
  }

  /**
   * Add the Bearer auth header to a existing header object.
   * @param headers
   */
  addAuthHeader(headers: any) {
    if (this.accessToken) {
      if (headers.set && typeof headers.set === "function") {
        // PouchDB headers are set as a map
        headers.set("Authorization", "Bearer " + this.accessToken);
      } else {
        // Interceptor headers are set as a simple object
        headers["Authorization"] = "Bearer " + this.accessToken;
      }
    }
  }

  /**
   * Clear the memoised Keycloak init so the next call re-runs initKeycloak.
   * Required after logout (Keycloak SPA state is otherwise stuck on the
   * previous session) and during recovery from a stuck init.
   */
  resetKeycloakInit(): void {
    this.initKeycloak.cache.clear();
    this.keycloakEventsSub?.unsubscribe();
    this.keycloakEventsSub = undefined;
  }

  /**
   * Forward to the keycloak logout endpoint to clear the session.
   */
  async logout() {
    this.resetKeycloakInit();
    this.accessToken = undefined;
    return await this.keycloak.logout(location.href);
  }

  /**
   * Open password reset page in browser.
   * Only works with internet connection.
   */
  changePassword(): Promise<any> {
    return this.keycloak.login({
      action: "UPDATE_PASSWORD",
      redirectUri: location.href,
    });
  }

  async getUserinfo(): Promise<KeycloakUserDto> {
    const user = await this.keycloak.getKeycloakInstance().loadUserInfo();
    return user as KeycloakUserDto;
  }

  /**
   * Log timestamp of last successful authentication
   */
  logSuccessfulAuth() {
    this.localStorage.setItem(
      KeycloakAuthService.LAST_AUTH_KEY,
      new Date().toISOString(),
    );
  }
}
