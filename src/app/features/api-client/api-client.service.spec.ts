import { TestBed } from "@angular/core/testing";
import { HttpClient } from "@angular/common/http";
import { signal } from "@angular/core";
import { of } from "rxjs";
import type { Mock } from "vitest";
import { environment } from "#src/environments/environment";
import { ApiClientService } from "./api-client.service";
import { BackendFeatureFlagsService } from "#src/app/utils/backend-feature-flags.service";

describe("ApiClientService", () => {
  let mockHttpClient: { get: Mock };
  let mockFeatures: { enabled: Mock };
  let originalKeycloakConfig: Pick<
    typeof environment,
    "userAdminApi" | "realm"
  >;

  beforeEach(() => {
    originalKeycloakConfig = {
      userAdminApi: environment.userAdminApi,
      realm: environment.realm,
    };
    mockHttpClient = { get: vi.fn() };
    mockFeatures = { enabled: vi.fn().mockReturnValue(signal(true)) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: mockHttpClient },
        { provide: BackendFeatureFlagsService, useValue: mockFeatures },
      ],
    });
  });

  afterEach(() => Object.assign(environment, originalKeycloakConfig));

  it.each<[string, boolean | undefined, boolean, boolean]>([
    ["offers it", true, true, false],
    ["does not offer it", false, false, false],
    ["has not answered yet", undefined, false, true],
  ])(
    "offers API client management as the backend features say: %s",
    (_, feature, isAvailable, isChecking) => {
      mockFeatures.enabled.mockReturnValue(signal(feature));
      const service = TestBed.inject(ApiClientService);

      expect(mockFeatures.enabled).toHaveBeenCalledWith("admin", "api-client");
      expect(service.isAvailable()).toBe(isAvailable);
      expect(service.isCheckingAvailability()).toBe(isChecking);
    },
  );

  it("gives the external system everything it needs to get tokens and call the API", () => {
    mockHttpClient.get.mockReturnValue(of({}));
    environment.userAdminApi = "https://keycloak.example.com/";
    environment.realm = "my-realm";
    const service = TestBed.inject(ApiClientService);

    const text = service.formatForSharing(
      { clientId: "api-tola-x7k2pq", clientSecret: "s3cret" },
      ["reporting_read", "reporting_write"],
    );

    expect(text).toContain(
      "https://keycloak.example.com/realms/my-realm/protocol/openid-connect/token",
    );
    expect(text).toContain(
      window.location.origin + environment.API_PROXY_PREFIX,
    );
    expect(text).toContain("api-tola-x7k2pq");
    expect(text).toContain("s3cret");
    expect(text).toContain("reporting_read reporting_write");
    // both reporting scopes share their documentation
    expect(text.match(/docs\/modules\/reporting\.md/g)).toHaveLength(1);
  });
});
