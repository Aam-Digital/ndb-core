/**
 * Temporary config migrations, extracted from ConfigService so the CLI
 * can import them without pulling in Angular or the full app bundle.
 *
 * Node-safe: no @angular/* imports.
 */

import { ConfigMigration } from "./config-migration";
import { normalizeEnumAdditional } from "../basic-datatypes/configurable-enum/configurable-enum.types";

/** {@link ConfigurableEnumDatatype.dataType}, as a literal because this file stays Angular-free */
const CONFIGURABLE_ENUM = "configurable-enum";

/**
 * Dashboard widgets that used to implicitly count / list "Child" records if no entity type was configured.
 */
const DASHBOARDS_DEFAULTING_TO_CHILD = [
  "ChildrenCountDashboard",
  "EntityCountDashboard",
  "NotesDashboard",
];

const migrateDashboardDefaultEntityType: ConfigMigration = (
  key,
  configPart,
) => {
  if (DASHBOARDS_DEFAULTING_TO_CHILD.includes(configPart?.component)) {
    configPart.config ||= {};
    configPart.config.entityType ??= "Child";
  }
  return configPart;
};

/**
 * `displayFullLengthOptionLabel` used to sit on any field, although only dropdown
 * fields ever applied it. It is one of their `additional` settings now.
 */
const migrateEnumDisplayFullLengthOptionLabel: ConfigMigration = (
  _key,
  configPart,
) => {
  const displayFullLengthOptionLabel = configPart?.displayFullLengthOptionLabel;
  if (
    displayFullLengthOptionLabel === undefined ||
    // the old field editor saved the setting on every field, whatever its type
    configPart.dataType !== CONFIGURABLE_ENUM
  ) {
    return configPart;
  }

  // A field config that does not name the options set itself has nowhere to put this:
  // writing `additional` on a view-level override would replace the set of the field
  // it overrides. The setting is left where it is rather than silently dropped.
  const settings = normalizeEnumAdditional(configPart.additional);
  if (settings?.enumId) {
    // also an explicit `false`: a public form shows the full labels by default,
    // so there it is not the same as configuring nothing
    configPart.additional = { ...settings, displayFullLengthOptionLabel };
    delete configPart.displayFullLengthOptionLabel;
  }

  return configPart;
};

/**
 * All temporary config migrations that fix legacy data formats.
 * Applied by both ConfigService (Angular app) and the admin CLI (`latest-config-formats`).
 * Order matters: earlier migrations may produce output consumed by later ones.
 *
 * Once a migration has been applied to all systems through the CLI, remove it from here.
 */
export const configMigrations: ConfigMigration[] = [
  migrateDashboardDefaultEntityType,
  migrateEnumDisplayFullLengthOptionLabel,
];

/**
 * Apply all config migrations to a plain JSON document.
 * Returns the migrated document as a plain object (no Angular entity re-hydration).
 * Used by the admin CLI; ConfigService wraps this and also applies the defaults that
 * feature modules register in the DefaultConfigMigrationRegistryService before calling
 * this, so the migrations above can see those default-added view configs too.
 */
export function applyConfigMigrations<E>(doc: E): E {
  return JSON.parse(JSON.stringify(doc), (_that, rawValue) => {
    let docPart = rawValue;
    for (const migration of configMigrations) {
      docPart = migration(_that, docPart);
    }
    return docPart;
  });
}
