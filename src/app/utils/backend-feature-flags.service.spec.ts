import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { NEVER, of, throwError } from "rxjs";
import type { Mock } from "vitest";
import { environment } from "#src/environments/environment";
import { BackendFeatureFlagsService } from "./backend-feature-flags.service";

describe("BackendFeatureFlagsService", () => {
  let mockHttpClient: { get: Mock };

  function createService() {
    TestBed.configureTestingModule({
      providers: [{ provide: HttpClient, useValue: mockHttpClient }],
    });
    return TestBed.inject(BackendFeatureFlagsService);
  }

  beforeEach(() => {
    mockHttpClient = { get: vi.fn() };
  });

  it("reads features and their sub-features", async () => {
    mockHttpClient.get.mockReturnValue(
      of({
        notification: { enabled: true, email: { enabled: false } },
        skill: { enabled: false },
      }),
    );
    const service = createService();

    expect(await service.isEnabled("notification")).toBe(true);
    expect(await service.isEnabled("notification", "email")).toBe(false);
    expect(await service.isEnabled("skill")).toBe(false);
    expect(await service.isEnabled("export")).toBe(false);
    expect(await service.isEnabled("export", "templates")).toBe(false);
  });

  it("asks the backend only once", async () => {
    mockHttpClient.get.mockReturnValue(of({ skill: { enabled: true } }));
    const service = createService();

    await service.isEnabled("skill");
    await service.isEnabled("export");

    expect(mockHttpClient.get).toHaveBeenCalledTimes(1);
    expect(mockHttpClient.get).toHaveBeenCalledWith(
      environment.API_PROXY_PREFIX + "/actuator/features",
    );
  });

  it("offers no feature without a backend", async () => {
    mockHttpClient.get.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 504 })),
    );
    const service = createService();

    expect(await service.isEnabled("skill")).toBe(false);
  });

  it("asks again after the backend could not be reached", async () => {
    mockHttpClient.get
      .mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 502 })),
      )
      .mockReturnValue(of({ skill: { enabled: true } }));
    const service = createService();

    expect(await service.isEnabled("skill")).toBe(false);
    expect(await service.isEnabled("skill")).toBe(true);
  });

  it("updates the signals when the connection is back after a failure", async () => {
    mockHttpClient.get
      .mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 0 })),
      )
      .mockReturnValue(of({ powerbi: { enabled: true } }));
    const service = createService();
    const powerbi = service.enabled("powerbi");
    await service.isEnabled("powerbi");
    expect(powerbi()).toBeUndefined();

    window.dispatchEvent(new Event("online"));
    await service.isEnabled("powerbi");

    expect(powerbi()).toBe(true);
  });

  it("treats an empty answer as no features", async () => {
    mockHttpClient.get.mockReturnValue(of(null));
    const service = createService();

    expect(await service.isEnabled("skill")).toBe(false);
    expect(mockHttpClient.get).toHaveBeenCalledTimes(1);
  });

  it("gives a signal that is undefined until the backend has answered", async () => {
    mockHttpClient.get.mockReturnValue(of({ powerbi: { enabled: true } }));
    const service = createService();
    const powerbi = service.enabled("powerbi");

    expect(powerbi()).toBeUndefined();
    await service.isEnabled("powerbi");

    expect(powerbi()).toBe(true);
  });

  it("keeps the signal undefined while the backend is still asked", () => {
    mockHttpClient.get.mockReturnValue(NEVER);
    const service = createService();

    expect(service.enabled("powerbi")()).toBeUndefined();
  });
});
