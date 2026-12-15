import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { NEVER, of, throwError } from "rxjs";
import type { Mock } from "vitest";
import { environment } from "#src/environments/environment";
import { EntityAbility } from "#src/app/core/permissions/ability/entity-ability";
import { PowerBiService } from "./powerbi.service";

describe("PowerBiService", () => {
  let mockHttpClient: { get: Mock; post: Mock; put: Mock };
  let ability: { can: Mock };

  beforeEach(() => {
    mockHttpClient = { get: vi.fn(), post: vi.fn(), put: vi.fn() };
    ability = { can: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: mockHttpClient },
        { provide: EntityAbility, useValue: ability },
      ],
    });
  });

  it.each([
    ["enables it", of({ powerbi: { enabled: true } }), true],
    ["has it disabled", of({ powerbi: { enabled: false } }), false],
    ["does not have the module", of({ skill: { enabled: true } }), false],
    [
      "is not deployed",
      throwError(() => new HttpErrorResponse({ status: 504 })),
      false,
    ],
  ])(
    "offers Power BI only if the backend %s",
    async (_, featuresResponse, expected) => {
      mockHttpClient.get.mockReturnValue(featuresResponse);
      const service = TestBed.inject(PowerBiService);

      TestBed.tick();
      await vi.waitFor(() =>
        expect(mockHttpClient.get).toHaveBeenCalledWith(
          environment.API_PROXY_PREFIX + "/actuator/features",
        ),
      );
      await new Promise((resolve) => setTimeout(resolve));

      expect(service.isAvailable()).toBe(expected);
    },
  );

  it("does not know yet whether Power BI is offered while the backend is still asked", () => {
    mockHttpClient.get.mockReturnValue(NEVER);
    const service = TestBed.inject(PowerBiService);

    TestBed.tick();

    expect(service.isAvailable()).toBeUndefined();
  });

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
});
