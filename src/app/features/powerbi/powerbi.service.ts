import { computed, inject, Injectable, resource } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { environment } from "#src/environments/environment";
import { Logging } from "#src/app/core/logging/logging.service";
import { failedHttpResponse } from "#src/app/utils/failed-http-response";

/** A Power BI dashboard the user may see. */
export interface PowerBiDashboard {
  /** identifies the dashboard in the backend; also the id of its permission record `PowerBiRefresh:<key>` */
  key: string;
  name: string;
}

export type PowerBiRefreshStatus = "NONE" | "RUNNING" | "COMPLETED" | "FAILED";

/** The latest update (refresh) of the data of a dashboard. */
export interface PowerBiRefreshState {
  /** `NONE` if the data was never updated */
  status: PowerBiRefreshStatus;
  /** ISO-8601 timestamps */
  startTime?: string | null;
  endTime?: string | null;
}

/** A dashboard with the identifiers of its Power BI dataset. */
export interface PowerBiDashboardSettings extends PowerBiDashboard {
  workspaceId: string;
  datasetId: string;
}

/** The Power BI settings as stored by the backend, which never returns the client secret. */
export interface PowerBiSettings {
  tenantId?: string | null;
  clientId?: string | null;
  clientSecretConfigured: boolean;
  dashboards: PowerBiDashboardSettings[];
}

export interface PowerBiSettingsUpdate {
  tenantId: string;
  clientId: string;
  /** a new secret; blank or left out keeps the stored one (required the first time) */
  clientSecret?: string;
  dashboards: PowerBiDashboardSettings[];
}

/** The keys have to match the backend's validation. */
export const POWERBI_DASHBOARD_KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,49}$/;
export const POWERBI_ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;
export const POWERBI_MAX_DASHBOARDS = 100;
export const POWERBI_MAX_NAME_LENGTH = 100;

/**
 * Starting updates (refreshes) of Power BI dashboards through the Power BI module of the aam-services backend.
 * see https://github.com/Aam-Digital/aam-services/blob/main/docs/api-specs/powerbi-api-v1.yaml
 */
@Injectable({
  providedIn: "root",
})
export class PowerBiService {
  private readonly http = inject(HttpClient);

  private readonly API_URL = environment.API_PROXY_PREFIX + "/v1/powerbi";

  private readonly featureFlagsResource = resource({
    loader: async () => {
      try {
        return await firstValueFrom(
          this.http.get<Record<string, { enabled: boolean }>>(
            environment.API_PROXY_PREFIX + "/actuator/features",
          ),
        );
      } catch (err) {
        // without the backend (usually a 504) the feature is just not available
        Logging.debug("Power BI module not available", err);
        return {};
      }
    },
  });

  /** Whether it is still being checked if the backend offers the Power BI module ({@link isAvailable}). */
  readonly isCheckingAvailability = this.featureFlagsResource.isLoading;

  /** Whether the backend of this system offers the Power BI module. */
  readonly isAvailable = computed(
    () => this.featureFlagsResource.value()?.["powerbi"]?.enabled ?? false,
  );

  /** The dashboards the user may see. */
  getDashboards(): Promise<PowerBiDashboard[]> {
    return firstValueFrom(
      this.http.get<PowerBiDashboard[]>(this.API_URL + "/dashboard"),
    );
  }

  getRefreshState(dashboardKey: string): Promise<PowerBiRefreshState> {
    return firstValueFrom(
      this.http.get<PowerBiRefreshState>(this.refreshUrl(dashboardKey)),
    );
  }

  /**
   * Start an update. The backend waits a short while for it to finish, so the result is usually
   * `COMPLETED` or `FAILED`, or `RUNNING` if it takes longer (then read the state again later).
   */
  startRefresh(dashboardKey: string): Promise<PowerBiRefreshState> {
    return firstValueFrom(
      this.http.post<PowerBiRefreshState>(this.refreshUrl(dashboardKey), null),
    );
  }

  getSettings(): Promise<PowerBiSettings> {
    return firstValueFrom(
      this.http.get<PowerBiSettings>(
        environment.API_PROXY_PREFIX + "/v1/admin/powerbi/settings",
      ),
    );
  }

  saveSettings(settings: PowerBiSettingsUpdate): Promise<PowerBiSettings> {
    return firstValueFrom(
      this.http.put<PowerBiSettings>(
        environment.API_PROXY_PREFIX + "/v1/admin/powerbi/settings",
        settings,
      ),
    );
  }

  private refreshUrl(dashboardKey: string): string {
    return `${this.API_URL}/dashboard/${encodeURIComponent(dashboardKey)}/refresh`;
  }
}

/**
 * Log a failed request to the Power BI module of the backend.
 * Expected failures (4xx, e.g. an update already running, or no connection) are only logged as debug,
 * so that they are not reported to the error monitoring; server errors (5xx) are logged as warning.
 */
export function logPowerBiRequestError(message: string, err: unknown) {
  const status = failedHttpResponse(err)?.status;
  if (status === 0 || (status >= 400 && status < 500)) {
    Logging.debug(message, err);
  } else {
    Logging.warn(message, err);
  }
}

/**
 * The message for the user of a failed request to the Power BI module of the backend.
 */
export function powerBiErrorMessage(err: unknown): string {
  const response = failedHttpResponse(err);
  const backendMessage: string | undefined = response?.error?.errorMessage;
  switch (response?.status) {
    case 0:
      return $localize`Could not connect to the server. Please check your network connection and try again.`;
    case 403:
      return $localize`You are not allowed to do this.`;
    case 409:
      return $localize`An update is already running.`;
    case 422:
      return backendMessage
        ? $localize`Power BI did not start the update: ${backendMessage}`
        : $localize`Power BI did not start the update.`;
    case 502:
      return $localize`Power BI could not be reached. Please try again later.`;
    default:
      return backendMessage
        ? $localize`Something went wrong: ${backendMessage}`
        : $localize`Something went wrong. Please try again later or contact support.`;
  }
}
