import { applyConfigMigrations } from "../../src/app/core/config/config-migrations.js";
import type { Couchdb } from "./couchdb-client.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** an entity type's config (`entity:<Type>` in `Config:CONFIG_ENTITY`), as far as the CLI uses it */
export interface EntityTypeConfig {
  label?: unknown;
  toStringAttributes?: string[];
  attributes?: Record<
    string,
    { dataType?: string; additional?: unknown; label?: unknown }
  >;
}

/** by entity type, e.g. `Child` */
export type EntityConfig = Record<string, EntityTypeConfig>;

/**
 * File fields of entity types defined in code (in their classes, e.g. `Note.attachment`),
 * which the system's config only extends.
 */
const BUILT_IN_FILE_FIELDS: Record<string, string[]> = {
  Note: ["attachment"],
  SiteSettings: ["logo"],
  PublicFormConfig: ["logo"],
};

const FILE_DATA_TYPES = ["file", "photo"];

/**
 * The entity types configured in the system's `Config:CONFIG_ENTITY`, with the config migrations of the
 * app applied; empty if the system has no such config.
 */
export async function loadEntityConfig(
  couchdb: Couchdb,
): Promise<EntityConfig> {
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
  const entityConfig: EntityConfig = {};
  for (const [key, value] of Object.entries(config.data ?? {})) {
    if (key.startsWith("entity:")) {
      entityConfig[key.slice("entity:".length)] = value;
    }
  }
  return entityConfig;
}

/**
 * The fields of an entity type that hold a file (dataType `file` or `photo`). The app stores such a
 * file as attachment `<field>` of the doc `<entityId>` in `app-attachments`; the field's value is the
 * original file name.
 */
export function getFileFields(
  entityConfig: EntityConfig,
  entityType: string,
): string[] {
  const configured = Object.entries(entityConfig[entityType]?.attributes ?? {})
    .filter(([, schema]) => FILE_DATA_TYPES.includes(schema?.dataType ?? ""))
    .map(([field]) => field);
  return [
    ...new Set([...(BUILT_IN_FILE_FIELDS[entityType] ?? []), ...configured]),
  ];
}

/**
 * All entity types with file fields (see {@link getFileFields}): those configured in the system and
 * those defined in code, even if the system's config does not mention them.
 *
 * @return the file fields by entity type; types without file fields are left out
 */
export function getFileFieldsByType(
  entityConfig: EntityConfig,
): Map<string, string[]> {
  const types = new Set([
    ...Object.keys(BUILT_IN_FILE_FIELDS),
    ...Object.keys(entityConfig),
  ]);
  const result = new Map<string, string[]>();
  for (const type of types) {
    const fields = getFileFields(entityConfig, type);
    if (fields.length > 0) result.set(type, fields);
  }
  return result;
}
