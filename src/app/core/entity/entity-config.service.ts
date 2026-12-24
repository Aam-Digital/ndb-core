import { Injectable, inject } from "@angular/core";
import { Entity, EntityConstructor } from "./model/entity";
import { ConfigService } from "../config/config.service";
import { EntityRegistry } from "./database-entity.decorator";
import { IconName } from "@fortawesome/fontawesome-svg-core";
import { EntityConfig } from "./entity-config";
import { addPropertySchema } from "./database-field.decorator";
import {
  PREFIX_VIEW_CONFIG,
  ViewConfig,
} from "../config/dynamic-routing/view-config.interface";
import {
  CONFIG_ENTITY_ROUTE_PREFIX,
  normalizeRoutePath,
} from "../config/dynamic-routing/route-paths";
import { EntitySchemaField } from "./schema/entity-schema-field";
import { EntitySchema } from "./schema/entity-schema";
import { EntityDetailsConfig } from "../entity-details/EntityDetailsConfig";
import { EntityListConfig } from "../entity-list/EntityListConfig";
import { EntitySchemaService } from "./schema/entity-schema.service";
import { Logging } from "../logging/logging.service";
import { EntityConfigReadyService } from "./entity-config-ready.service";
import { RawConfig } from "../config/multi-lingual-config";
import { mergeLocaleConfig } from "../language/active-locale";

/**
 * A service that allows to work with configuration-objects
 * related to entities such as assigning dynamic attributes
 * and their schemas to existing entities
 */
@Injectable({
  providedIn: "root",
})
export class EntityConfigService {
  private readonly configService = inject(ConfigService);
  private readonly entities = inject(EntityRegistry);
  private readonly entitySchemaService = inject(EntitySchemaService);
  private readonly entityConfigReady = inject(EntityConfigReadyService);

  /** @deprecated will become private, use the service to access the data */
  static readonly PREFIX_ENTITY_CONFIG = "entity:";

  // TODO remove this?
  /** original initial entity schemas without overrides from config */
  private coreEntitySchemas = new Map<string, EntitySchema>();

  static getDetailsViewId(entityConfig: EntityConfig) {
    return this.getListViewId(entityConfig) + "/:id";
  }
  static getListViewId(entityConfig: EntityConfig) {
    return PREFIX_VIEW_CONFIG + entityConfig.route.replace(/^\//, "");
  }

  // TODO: merge with EntityRegistry?

  constructor() {
    this.storeCoreEntitySchemas();
  }

  private storeCoreEntitySchemas() {
    this.entities.forEach((ctr, key) => {
      this.coreEntitySchemas.set(key, this.deepCopySchema(ctr.schema));
    });
  }

  private deepCopySchema(schema: EntitySchema): EntitySchema {
    return new Map<string, EntitySchemaField>(
      JSON.parse(JSON.stringify(Array.from(schema))),
    );
  }

  /**
   * Assigns additional schema-fields to all entities that are
   * defined inside the config. Entities that are not registered
   * using the {@link DatabaseEntity}-Decorator won't work and will
   * trigger an error message
   */
  setupEntitiesFromConfig() {
    this.setupEntities(
      this.configService
        .getAllConfigs<EntityConfig & { _id: string }>(
          EntityConfigService.PREFIX_ENTITY_CONFIG,
        )
        .map((config) => [
          config._id.substring(EntityConfigService.PREFIX_ENTITY_CONFIG.length),
          config,
        ]),
    );
  }

  setupEntities(configs: Iterable<[string, EntityConfig]>) {
    for (const [id, config] of configs) {
      if (!this.entities.has(id)) {
        this.createNewEntity(id, config.extends);
      }
      const ctor = this.entities.get(id);
      this.setCoreSchemaAttributes(ctor, config.extends);
      this.addConfigAttributes(ctor, config);
    }

    this.entityConfigReady.markSetupCompleted();
  }

  private createNewEntity(id: string, parent: string) {
    const parentClass = this.entities.has(parent)
      ? this.entities.get(parent)
      : Entity;

    const schema = this.deepCopySchema(parentClass.schema);
    class DynamicClass extends parentClass {
      static override schema = schema;
      static override ENTITY_TYPE = id;
    }

    this.entities.set(id, DynamicClass);
  }

  /**
   * Set field definitons from the core schema to ensure undoing customized attributes is correctly applied.
   * @param entityType
   * @param parent
   */
  private setCoreSchemaAttributes(
    entityType: EntityConstructor,
    parent: string,
  ) {
    const coreEntityId = parent ?? entityType.ENTITY_TYPE;
    const coreSchema =
      this.coreEntitySchemas.get(coreEntityId) ?? Entity.schema;

    for (const [key, value] of coreSchema.entries()) {
      addPropertySchema(
        entityType.prototype,
        key,
        JSON.parse(JSON.stringify(value)),
      );
    }
  }

  /**
   * Appends the given (dynamic) attributes to the schema of the provided Entity.
   * If no arguments are provided, they will be loaded from the config
   * @param entityType The type to add the attributes to
   * @param configAttributes The attributes to add
   */
  public addConfigAttributes<T extends Entity>(
    entityType: EntityConstructor,
    configAttributes?: EntityConfig,
  ) {
    const entityConfig = configAttributes || this.getEntityConfig(entityType);
    for (const [key, value] of Object.entries(entityConfig?.attributes ?? {})) {
      if (typeof value !== "object" || value === null) {
        Logging.warn(
          "Invalid config attribute: expected an object. Skipping field.",
          { key, entityType: entityType.ENTITY_TYPE, actualType: typeof value },
        );
        continue;
      }
      delete value["_isCustomizedField"]; // clean up previous flag that is not deprecated
      const normalized = this.normalizeDatatypeDefaults(value);
      addPropertySchema(
        entityType.prototype,
        key,
        this.keepCoreInternalAttributes(entityType, key, normalized),
      );
    }

    // TODO: shall we just assign all properties that are present in the config object?
    entityType.toStringAttributes =
      entityConfig.toStringAttributes ?? entityType.toStringAttributes;
    entityType.toBlockDetailsAttributes =
      entityConfig.toBlockDetailsAttributes ??
      entityType.toBlockDetailsAttributes;
    entityType.label = entityConfig.label ?? entityType.label;
    entityType.labelPlural = entityConfig.labelPlural ?? entityType.labelPlural;
    entityType.icon = (entityConfig.icon as IconName) ?? entityType.icon;
    entityType.color = entityConfig.color ?? entityType.color;
    entityType.route = entityConfig.route ?? entityType.route;
    entityType.hasPII = entityConfig.hasPII ?? entityType.hasPII;
    entityType.enableUserAccounts =
      entityConfig?.enableUserAccounts ?? entityType?.enableUserAccounts;

    entityType._isCustomizedType = true;
  }

  /**
   * A config entry replaces the whole schema field.
   * For a core internal field (e.g. `created`) that would drop its internal flag and label,
   * so these always stay as defined in the core schema.
   */
  private keepCoreInternalAttributes(
    entityType: EntityConstructor,
    fieldId: string,
    configField: EntitySchemaField,
  ): EntitySchemaField {
    const coreField = entityType.schema.get(fieldId);
    if (!coreField?.internalField) {
      return configField;
    }
    return {
      ...configField,
      internalField: coreField.internalField,
      label: coreField.label ?? configField.label,
    };
  }

  /**
   * Let the datatype normalize any schema field properties it requires.
   * (e.g. a datatype may enforce `isArray: true`)
   */
  private normalizeDatatypeDefaults(
    schemaField: EntitySchemaField,
  ): EntitySchemaField {
    if (!schemaField.dataType) {
      return schemaField;
    }
    const dataType = this.entitySchemaService.getDatatypeOrDefault(
      schemaField.dataType,
      true,
    );
    return dataType?.normalizeSchemaField(schemaField) ?? schemaField;
  }

  /**
   * Returns the `EntityConfig` from the config service that contains additional
   * fields for a certain entity
   * @param entityType The type to get the config for
   */
  public getEntityConfig(entityType: EntityConstructor): EntityConfig {
    const configName =
      EntityConfigService.PREFIX_ENTITY_CONFIG + entityType.ENTITY_TYPE;
    return this.configService.getConfig<EntityConfig>(configName);
  }

  /**
   * Like {@link getEntityConfig}, but with raw values: any multi-lingual texts
   * are returned as their full per-language map rather than resolved to the
   * active language. Required when editing config values that are saved back
   * to the config document.
   */
  public getRawEntityConfig(
    entityType: EntityConstructor,
  ): RawConfig<EntityConfig> {
    const configName =
      EntityConfigService.PREFIX_ENTITY_CONFIG + entityType.ENTITY_TYPE;
    return this.configService.getRawConfig<EntityConfig>(configName);
  }

  /**
   * A field's `additional` with the texts of all languages restored from the config document,
   * which the runtime schema does not hold (it is resolved to the active language).
   *
   * @param edited the value as it is edited, which keeps any change made since the config was saved
   */
  getRawFieldAdditional<T>(
    entityType: EntityConstructor,
    fieldId: string,
    edited: T,
  ): T {
    const raw =
      this.getRawEntityConfig(entityType)?.attributes?.[fieldId]?.additional;
    return mergeLocaleConfig(raw, edited);
  }

  getDetailsViewConfig(
    entityType: EntityConstructor,
  ): ViewConfig<EntityDetailsConfig> {
    return this.configService.getConfig<ViewConfig<EntityDetailsConfig>>(
      EntityConfigService.getDetailsViewId(entityType),
    );
  }
  getListViewConfig(
    entityType: EntityConstructor,
  ): ViewConfig<EntityListConfig> {
    return this.configService.getConfig<ViewConfig<EntityListConfig>>(
      EntityConfigService.getListViewId(entityType),
    );
  }
}

export function getEntityRuntimeRoute(entityType: EntityConstructor): string {
  return `/${CONFIG_ENTITY_ROUTE_PREFIX}/${normalizeRoutePath(entityType.route)}`;
}

export function getEntityRuntimeDetailsRoutePath(
  entityType: EntityConstructor,
): string {
  return `${getEntityRuntimeRoute(entityType).replace(/^\//, "")}/:id`;
}
