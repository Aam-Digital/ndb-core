import type { KeycloakConfig } from "./credentials.js";

/** The client in the `master` realm the CLI authenticates as (see cli/README.md). */
const KEYCLOAK_CLIENT_ID = "ndb-core-cli";

const KEYCLOAK_FETCH_TIMEOUT_MS = 15_000;

function createTimeoutSignal(): AbortSignal {
  if (typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(KEYCLOAK_FETCH_TIMEOUT_MS);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), KEYCLOAK_FETCH_TIMEOUT_MS);
  return controller.signal;
}

export async function getKeycloakToken(
  config?: KeycloakConfig,
): Promise<string> {
  const url = config?.url ?? process.env["KEYCLOAK_URL"];
  const clientSecret =
    config?.clientSecret ?? process.env["KEYCLOAK_CLIENT_SECRET"];
  if (!url)
    throw new Error(
      "Keycloak URL not configured (set keycloak.url in credentials.json or KEYCLOAK_URL env)",
    );
  if (!clientSecret) {
    throw new Error(
      "Keycloak client secret not configured (set keycloak.clientSecret in credentials.json or KEYCLOAK_CLIENT_SECRET env)",
    );
  }

  const params = new URLSearchParams();
  params.set("grant_type", "client_credentials");
  params.set("client_id", KEYCLOAK_CLIENT_ID);
  params.set("client_secret", clientSecret);

  const res = await fetch(
    `${url}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      signal: createTimeoutSignal(),
    },
  );
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(
      `Keycloak token request failed (${res.status}): ${errBody}`,
    );
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

/**
 * The number of enabled users of a realm. Uses the count endpoint, because
 * Keycloak limits the user list to 100 entries unless told otherwise.
 */
export async function getUserCountFromKeycloak(
  org: string,
  token: string,
  config?: KeycloakConfig,
): Promise<number> {
  const url = config?.url ?? process.env["KEYCLOAK_URL"];
  if (!url)
    throw new Error(
      "Keycloak URL not configured (set keycloak.url in credentials.json or KEYCLOAK_URL env)",
    );

  const res = await fetch(
    `${url}/admin/realms/${org}/users/count?enabled=true`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: createTimeoutSignal(),
    },
  );
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(
      `Keycloak user count request failed for realm "${org}" (${res.status}): ${errBody}`,
    );
  }
  return res.json() as Promise<number>;
}
