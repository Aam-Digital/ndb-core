import { describe, expect, it, vi, beforeEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function makeJsonResponse(data: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  } as Response;
}

describe("KeycloakClient", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("KEYCLOAK_URL", "https://auth.example.com");
    vi.stubEnv("KEYCLOAK_CLIENT_SECRET", "secret");
  });

  it("getKeycloakToken sends correct form body and returns access_token", async () => {
    const { getKeycloakToken } = await import("./keycloak-client");
    mockFetch.mockResolvedValueOnce(
      makeJsonResponse({ access_token: "tok123" }),
    );

    const token = await getKeycloakToken();

    expect(token).toBe("tok123");
    const [url, opts] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://auth.example.com/realms/master/protocol/openid-connect/token",
    );
    const params = new URLSearchParams(opts.body as string);
    expect(params.get("grant_type")).toBe("client_credentials");
    expect(params.get("client_id")).toBe("ndb-core-cli");
    expect(params.get("client_secret")).toBe("secret");
    expect(opts.signal).toBeDefined();
  });

  it("getUserCountFromKeycloak returns the number of enabled users, not limited to a page of the user list", async () => {
    const { getUserCountFromKeycloak } = await import("./keycloak-client");
    mockFetch.mockResolvedValueOnce(makeJsonResponse(116));

    const result = await getUserCountFromKeycloak("demo", "tok123");

    expect(result).toBe(116);
    const [url, opts] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://auth.example.com/admin/realms/demo/users/count?enabled=true",
    );
    expect((opts.headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer tok123",
    );
    expect(opts.signal).toBeDefined();
  });

  it("throws with readable message when KEYCLOAK_URL is not set", async () => {
    vi.stubEnv("KEYCLOAK_URL", "");
    const { getKeycloakToken } = await import("./keycloak-client");

    await expect(getKeycloakToken()).rejects.toThrow(
      /Keycloak URL not configured/,
    );
  });
  it("throws with readable message when KEYCLOAK_CLIENT_SECRET is not set", async () => {
    vi.stubEnv("KEYCLOAK_CLIENT_SECRET", "");
    const { getKeycloakToken } = await import("./keycloak-client");

    await expect(getKeycloakToken()).rejects.toThrow(
      /Keycloak client secret not configured/,
    );
  });
});
