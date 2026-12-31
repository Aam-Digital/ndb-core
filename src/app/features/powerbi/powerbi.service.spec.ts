import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { signal } from "@angular/core";
import { of } from "rxjs";
import type { Mock } from "vitest";
import { environment } from "#src/environments/environment";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { BackendFeatureFlagsService } from "#src/app/utils/backend-feature-flags.service";
import { Logging } from "#src/app/core/logging/logging.service";
import {
  PowerBiService,
  logPowerBiError,
  powerBiErrorMessage,
} from "./powerbi.service";

describe("PowerBiService", () => {
  let mockHttpClient: { get: Mock; post: Mock; put: Mock };
  let ability: { can: Mock };
  let mockFeatures: { enabled: Mock };

  beforeEach(() => {
    mockHttpClient = { get: vi.fn(), post: vi.fn(), put: vi.fn() };
    ability = { can: vi.fn() };
    mockFeatures = { enabled: vi.fn().mockReturnValue(signal(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: mockHttpClient },
        { provide: BackendFeatureFlagsService, useValue: mockFeatures },
        { provide: EntityAbility, useValue: ability },
      ],
    });
  });

  it.each<[boolean | undefined]>([[true], [false], [undefined]])(
    "offers Power BI as the backend features say: %s",
    (feature) => {
      mockFeatures.enabled.mockReturnValue(signal(feature));
      const service = TestBed.inject(PowerBiService);

      expect(mockFeatures.enabled).toHaveBeenCalledWith("powerbi");
      expect(service.isAvailable()).toBe(feature);
    },
  );

  it("checks the update permission on the record of the dashboard", () => {
    mockHttpClient.get.mockReturnValue(of({}));
    ability.can.mockReturnValue(true);
    const service = TestBed.inject(PowerBiService);

    expect(service.canUpdate({ key: "results", name: "Results" })).toBe(true);

    const [action, record] = ability.can.mock.calls[0];
    expect(action).toBe("update");
    expect(record.getId()).toBe("PowerBiRefresh:results");
  });

  it("starts an update of the dashboard with the given key", async () => {
    mockHttpClient.get.mockReturnValue(of({}));
    mockHttpClient.post.mockReturnValue(of({ status: "RUNNING" }));
    const service = TestBed.inject(PowerBiService);

    const state = await service.startRefresh("programme results");

    expect(state.status).toBe("RUNNING");
    expect(mockHttpClient.post).toHaveBeenCalledWith(
      environment.API_PROXY_PREFIX +
        "/v1/powerbi/dashboard/programme%20results/refresh",
      null,
    );
  });

  it.each([
    [403, undefined, "not allowed"],
    [409, undefined, "already running"],
    [
      422,
      "Daily refresh limit reached",
      "did not start the update: Daily refresh limit reached",
    ],
    [422, undefined, "did not start the update."],
    [502, "Power BI sign-in failed", "Power BI sign-in failed"],
  ])(
    "tells the user what a failed request with status %s means",
    (status, backendMessage, expectedMessage) => {
      const error = new HttpErrorResponse({
        status,
        error: { errorMessage: backendMessage },
      });

      expect(powerBiErrorMessage(error)).toContain(expectedMessage);
    },
  );

  it.each<[number, "debug" | "warn"]>([
    [0, "debug"],
    [409, "debug"],
    [422, "debug"],
    [500, "warn"],
    [502, "debug"],
  ])("logs a failed request with status %s as %s", (status, expectedLevel) => {
    const debug = vi.spyOn(Logging, "debug").mockImplementation(() => {});
    const warn = vi.spyOn(Logging, "warn").mockImplementation(() => {});

    logPowerBiError("failed", new HttpErrorResponse({ status }));

    expect(debug).toHaveBeenCalledTimes(expectedLevel === "debug" ? 1 : 0);
    expect(warn).toHaveBeenCalledTimes(expectedLevel === "warn" ? 1 : 0);
    vi.restoreAllMocks();
  });
});
