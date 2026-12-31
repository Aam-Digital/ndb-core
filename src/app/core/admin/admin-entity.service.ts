import { EventEmitter, inject, Injectable } from "@angular/core";
import { Subject } from "rxjs";
import { EntityConstructor } from "../entity/model/entity";
import { Config } from "../config/config";
import { EntityConfig } from "../entity/entity-config";
import { EntityConfigService } from "../entity/entity-config.service";
import { EntityMapperService } from "../entity/entity-mapper/entity-mapper.service";
import { EntityListConfig } from "../entity-list/EntityListConfig";
import { EntityDetailsConfig } from "../entity-details/EntityDetailsConfig";
import { DynamicComponentConfig } from "../config/dynamic-components/dynamic-component-config.interface";
import { NoteDetailsConfig } from "#src/app/child-dev-project/notes/note-details/note-details-config.interface";
import { RawConfig } from "../config/multi-lingual-config";
import {
  mergeLocaleConfig,
  mergeLocaleTranslations,
} from "../language/active-locale";

/**
 * Simply service to centralize updates between various admin components in the form builder.
 */
@Injectable({
  providedIn: "root",
})
export class AdminEntityService {
  public entitySchemaUpdated = new EventEmitter<void>();

  /**
   * Emits an entity type other than the one of the open admin page after its schema was changed in memory,
   * so that the page saves it together with its own type (or restores it on cancel).
   */
  public readonly relatedEntityModified = new Subject<EntityConstructor>();

  private entityMapper = inject(EntityMapperService);

  /**
   * Set a new schema field to the given entity and trigger update event for related admin components.
   * @param entityType
   * @param fieldId
   * @param updatedEntitySchema
   */
  updateSchemaField(
    entityType: EntityConstructor,
    fieldId: any,
    updatedEntitySchema: any,
  ) {
    entityType.schema.set(fieldId, updatedEntitySchema);
    this.entitySchemaUpdated.next();
  }

  /**
   * Updates the EntityConfig in the database to take any in-memory changes
   * of the EntityConstructor and persist them to the config doc.
   *
   * @param entityConstructor The entity type to be updated in the Config DB
   * @param configEntitySettings (optional) general entity settings to also be applied
   * @param configListView (optional) list view settings also to be applied
   * @param configDetailsView (optional) details view settings also to be applied
   * @param additionalEntityConstructors (optional) additional entity types to save in the same transaction
   */
  public async setAndSaveEntityConfig(
    entityConstructor: EntityConstructor,
    configEntitySettings?: RawConfig<EntityConfig>,
    configListView?: DynamicComponentConfig<EntityListConfig>,
    configDetailsView?: DynamicComponentConfig<
      EntityDetailsConfig | NoteDetailsConfig
    >,
    additionalEntityConstructors?: EntityConstructor[],
  ): Promise<{ previous: Config; current: Config }> {
    const originalConfig = await this.entityMapper.load(
      Config,
      Config.CONFIG_KEY,
    );
    const newConfig = originalConfig.copy();

    // Update the main entity schema
    this.updateConfigWithEntitySchema(
      newConfig,
      entityConstructor,
      configEntitySettings,
    );

    // Add additional view config if available
    if (configListView) {
      newConfig.data[EntityConfigService.getListViewId(entityConstructor)] =
        configListView;
    }
    if (configDetailsView) {
      newConfig.data[EntityConfigService.getDetailsViewId(entityConstructor)] =
        configDetailsView;
    }

    // Update additional entity schemas (e.g., related entities modified through panels)
    for (const additionalEntity of additionalEntityConstructors ?? []) {
      this.updateConfigWithEntitySchema(newConfig, additionalEntity);
    }

    const updatedConfig: Config = await this.entityMapper.save(newConfig);
    return { previous: originalConfig, current: updatedConfig };
  }

  private updateConfigWithEntitySchema(
    newConfig: Config,
    entityConstructor: EntityConstructor,
    configEntitySettings?: RawConfig<EntityConfig>,
  ) {
    let entitySchemaConfig: EntityConfig =
      this.getEntitySchemaFromConfig(newConfig, entityConstructor) ?? {};
    // Initialize config if not present
    entitySchemaConfig.attributes = entitySchemaConfig.attributes ?? {};

    for (const [fieldId, field] of entityConstructor.schema.entries()) {
      // Skip internal fields that are defined in the base Entity class
      if (field.internalField) {
        continue;
      }
      // the runtime schema holds values resolved to the active language, so merge
      // onto the raw config to keep translations of other languages - including the
      // nested ones, e.g. the labels of the columns of an embedded table
      entitySchemaConfig.attributes[fieldId] = mergeLocaleConfig(
        entitySchemaConfig.attributes[fieldId],
        field,
      );
    }

    // Add additional general settings if available
    if (configEntitySettings) {
      Object.assign(
        entitySchemaConfig,
        mergeLocaleTranslations(entitySchemaConfig, configEntitySettings),
      );
    }
  }

  private getEntitySchemaFromConfig(
    config: Config<unknown>,
    entityConstructor: EntityConstructor,
  ): EntityConfig {
    const entityConfigKey =
      EntityConfigService.PREFIX_ENTITY_CONFIG + entityConstructor.ENTITY_TYPE;

    if (!config.data[entityConfigKey]) {
      config.data[entityConfigKey] = {};
    }

    return config.data[entityConfigKey];
  }
}
