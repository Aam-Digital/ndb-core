import { computed, inject, Injectable, signal, Signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { environment } from "#src/environments/environment";
import { Logging } from "#src/app/core/logging/logging.service";

/**
 * Status of a feature of the aam-services backend;
 * sub-features are nested under their parent feature (e.g. `notification.email`).
 */
export interface BackendFeatureFlag {
  enabled: boolean;
  [subFeature: string]: boolean | BackendFeatureFlag;
}

/**
 * Which features the aam-services backend of this system offers,
 * as reported by its `/actuator/features` endpoint.
 * The endpoint is asked once, the first time a feature is checked.
 */
@Injectable({
  providedIn: "root",
})
export class BackendFeatureFlagsService {
  private readonly http = inject(HttpClient);

  private readonly flags = signal<
    Record<string, BackendFeatureFlag> | undefined
  >(undefined);
  private request: Promise<Record<string, BackendFeatureFlag>> | undefined;

  /**
   * Whether the backend offers the feature (e.g. `isEnabled("notification", "email")`).
   * Without a backend (usually a 502 or 504) or without the feature, it is not available.
   */
  async isEnabled(...feature: string[]): Promise<boolean> {
    return isFlagEnabled(await this.load(), feature);
  }

  /**
   * Like {@link isEnabled}, but a signal that is `undefined` until the backend has answered.
   */
  enabled(...feature: string[]): Signal<boolean | undefined> {
    void this.load();
    return computed(() => {
      const flags = this.flags();
      return flags ? isFlagEnabled(flags, feature) : undefined;
    });
  }

  private load(): Promise<Record<string, BackendFeatureFlag>> {
    this.request ??= firstValueFrom(
      this.http.get<Record<string, BackendFeatureFlag>>(
        environment.API_PROXY_PREFIX + "/actuator/features",
      ),
    )
      .catch((err) => {
        Logging.debug("Backend feature flags not available", err);
        return {};
      })
      .then((flags) => {
        this.flags.set(flags);
        return flags;
      });
    return this.request;
  }
}

function isFlagEnabled(
  flags: Record<string, BackendFeatureFlag>,
  feature: string[],
): boolean {
  let flag: boolean | BackendFeatureFlag | undefined = flags[feature[0]];
  for (const name of feature.slice(1)) {
    flag = typeof flag === "object" ? flag[name] : undefined;
  }
  return typeof flag === "object" && flag.enabled === true;
}
