import { inject, Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { environment } from "#src/environments/environment";
import { Logging } from "#src/app/core/logging/logging.service";
import { failedHttpResponse } from "#src/app/utils/failed-http-response";
import { errorMessageOf, logRequestError } from "#src/app/utils/request-error";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { PowerBiRefresh } from "./powerbi-refresh";
import { BackendFeatureFlagsService } from "#src/app/utils/backend-feature-flags.service";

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
  /**
   * refreshes of any kind (e.g. scheduled ones too) that started today, in the time zone of the dataset's
   * refresh settings (the day Power BI counts its daily limit in); only when the status is read
   */
  refreshesToday?: number | null;
  /** ISO-8601 timestamp when that day ends, so when the count starts again */
  nextResetAt?: string | null;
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

/**
 * Starting updates (refreshes) of Power BI dashboards through the Power BI module of the aam-services backend.
 * see https://github.com/Aam-Digital/aam-services/blob/main/docs/api-specs/powerbi-api-v1.yaml
 */
@Injectable({
  providedIn: "root",
})
export class PowerBiService {
  private readonly http = inject(HttpClient);
  private readonly ability = inject(EntityAbility);

  private readonly API_URL = environment.API_PROXY_PREFIX + "/v1/powerbi";
  private readonly SETTINGS_URL =
    environment.API_PROXY_PREFIX + "/v1/admin/powerbi/settings";

  /**
   * Whether the backend of this system offers the Power BI module;
   * `undefined` while that is still being checked.
   */
  readonly isAvailable = inject(BackendFeatureFlagsService).enabled("powerbi");

  /** The dashboards the user may see. */
  getDashboards(): Promise<PowerBiDashboard[]> {
    return firstValueFrom(
      this.http.get<PowerBiDashboard[]>(this.API_URL + "/dashboard"),
    );
  }

  /** Whether the user may start an update of the dashboard. */
  canUpdate(dashboard: PowerBiDashboard): boolean {
    return this.ability.can("update", new PowerBiRefresh(dashboard.key));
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
    return firstValueFrom(this.http.get<PowerBiSettings>(this.SETTINGS_URL));
  }

  saveSettings(settings: PowerBiSettingsUpdate): Promise<PowerBiSettings> {
    return firstValueFrom(
      this.http.put<PowerBiSettings>(this.SETTINGS_URL, settings),
    );
  }

  private refreshUrl(dashboardKey: string): string {
    return `${this.API_URL}/dashboard/${encodeURIComponent(dashboardKey)}/refresh`;
  }
}

/**
 * The message for the user of a failed request to the Power BI module of the backend.
 */
export function powerBiErrorMessage(err: unknown): string {
  const response = failedHttpResponse(err);
  const backendMessage: string | undefined = response?.error?.errorMessage;
  switch (response?.status) {
    case 403:
      return $localize`You are not allowed to do this.`;
    case 409:
      return $localize`An update is already running.`;
    case 422:
      return backendMessage
        ? $localize`Power BI did not start the update: ${backendMessage}`
        : $localize`Power BI did not start the update.`;
    default:
      return errorMessageOf(err);
  }
}

/**
 * Log a failed request to the Power BI module. A 502 (Power BI is down, or its sign-in details are wrong)
 * is not something developers can fix and the user is shown the reason, so it is not reported as a warning.
 */
export function logPowerBiError(message: string, err: unknown) {
  if (failedHttpResponse(err)?.status === 502) {
    Logging.debug(message, err);
  } else {
    logRequestError(message, err);
  }
}

/** Whether the update of the data is still going on. */
export function isRunning(state?: PowerBiRefreshState | null): boolean {
  return state?.status === "RUNNING";
}
