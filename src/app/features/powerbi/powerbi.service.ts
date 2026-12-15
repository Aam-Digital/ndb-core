import { computed, inject, Injectable, resource } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { environment } from "#src/environments/environment";
import { Logging } from "#src/app/core/logging/logging.service";
import { failedHttpResponse } from "#src/app/utils/failed-http-response";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { PowerBiRefresh } from "./powerbi-refresh";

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
  private readonly ability = inject(EntityAbility);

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

  /**
   * Whether the backend of this system offers the Power BI module;
   * `undefined` while that is still being checked.
   */
  readonly isAvailable = computed(() =>
    this.featureFlagsResource.hasValue()
      ? (this.featureFlagsResource.value()?.["powerbi"]?.enabled ?? false)
      : undefined,
  );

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
    default:
      return backendMessage
        ? $localize`Something went wrong: ${backendMessage}`
        : $localize`Something went wrong. Please try again later or contact support.`;
  }
}
