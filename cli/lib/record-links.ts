import { applyConfigMigrations } from "../../src/app/core/config/config-migrations.js";
import type { Couchdb } from "./couchdb-client.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Links into the app to the details view of records, as the app links them itself:
 * `https://<system>/c/<route>/<id without its type>`, with the entity type's `route` from the system's
 * config (default: the type in lower case).
 *
 * Create it with {@link RecordLinks.load}.
 */
export class RecordLinks {
  constructor(
    private readonly host: string,
    private readonly config: Record<string, any>,
  ) {}

  /** reads the system's `Config:CONFIG_ENTITY` (its entity types and views) */
  static async load(couchdb: Couchdb): Promise<RecordLinks> {
    let config: { data?: Record<string, any> } = {};
    try {
      config = applyConfigMigrations(
        await couchdb.get<{ data?: Record<string, any> }>(
          "/app/Config:CONFIG_ENTITY",
        ),
      );
    } catch (err) {
      if ((err as { status?: number }).status !== 404) throw err;
    }
    return new RecordLinks(couchdb.url, config.data ?? {});
  }

  /** the link to the record's details view; undefined if its type has no details view (`view:<route>/:id`) */
  link(entityId: string): string | undefined {
    const type = entityId.split(":")[0];
    const route = String(
      this.config[`entity:${type}`]?.route ?? type.toLowerCase(),
    ).replace(/^\//, "");
    if (!this.config[`view:${route}/:id`]) return undefined;
    const id = entityId.slice(type.length + 1);
    return `https://${this.host}/c/${route}/${encodeURIComponent(id)}`;
  }
}
