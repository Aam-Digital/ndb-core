import { getCredentials, type SystemCredentials } from "./credentials.js";
import { OrgRunner } from "./org-runner.js";
import { noteInRunLog } from "./run-log.js";

export async function loadCredentials(opts: {
  credentials?: string;
  org?: string;
  category?: string;
  excludeCategory?: string;
}): Promise<{
  orgs: SystemCredentials[];
  keycloak: Awaited<ReturnType<typeof getCredentials>>["keycloak"];
} | null> {
  let file: Awaited<ReturnType<typeof getCredentials>>;
  try {
    file = await getCredentials(opts.credentials, {
      org: opts.org,
      category: opts.category,
      excludeCategory: opts.excludeCategory,
    });
  } catch (e: unknown) {
    console.error(e instanceof Error ? e.message : String(e));
    return null;
  }

  const orgs = OrgRunner.filterOrgs(file.orgs, opts);
  if (orgs.length === 0) {
    console.error(`\nNo orgs matched ${describeFilter(opts)}.\n`);
    return null;
  }
  noteInRunLog(
    `orgs (${describeFilter(opts)}): ${orgs.map((o) => o.name ?? o.url).join(", ")}`,
  );
  return { orgs, keycloak: file.keycloak };
}

function describeFilter(opts: {
  org?: string;
  category?: string;
  excludeCategory?: string;
}): string {
  const parts: string[] = [];
  if (opts.org) parts.push(`--org "${opts.org}"`);
  if (opts.category) parts.push(`--category "${opts.category}"`);
  if (opts.excludeCategory) {
    parts.push(`--exclude-category "${opts.excludeCategory}"`);
  }
  return parts.length > 0 ? parts.join(" ") : "all";
}
