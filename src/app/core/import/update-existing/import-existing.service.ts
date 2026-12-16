import { inject, Injectable } from "@angular/core";
import { Entity } from "../../entity/model/entity";
import {
  ImportDataChange,
  ImportExistingSettings,
  ImportMetadata,
  ImportSettings,
} from "../import-metadata";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { EntitySchemaService } from "../../entity/schema/entity-schema.service";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { Logging } from "../../logging/logging.service";
import { isEqual } from "lodash-es";
import { stateBeforeCreation } from "../../../features/inherited-field/automated-field-update/change-set";

/**
 * Import data to update existing records
 * (extending the basic `ImportService`)
 */
@Injectable({
  providedIn: "root",
})
export class ImportExistingService {
  static readonly MULTIPLE_MATCHING_ENTITIES_KEY = "_multipleMatchingEntities";

  private readonly entityMapper = inject(EntityMapperService);
  private readonly schemaService = inject(EntitySchemaService);

  /**
   * If a matching existing entity is found, return that with the imported data applied to it.
   * @param importEntities The newly generated entity from the import data
   * @param importSettings
   */
  async applyExistingEntitiesIfApplicable(
    importEntities: Entity[],
    importSettings: ImportSettings,
  ): Promise<Entity[]> {
    const mappedFields = this.getMappedPropertyNames(
      importSettings.columnMapping,
    );
    const matchFields = this.getMatchingFields(importSettings, mappedFields);
    if (matchFields.length === 0) {
      return importEntities;
    }

    const existingEntities = await this.entityMapper.loadType(
      importSettings.entityType,
    );

    return importEntities.map((entity) =>
      this.applyToExistingEntityIfApplicable(
        entity,
        existingEntities,
        mappedFields,
        matchFields,
        importSettings.importExisting ?? {},
      ),
    );
  }

  private getMappedPropertyNames(
    columnMapping: ImportSettings["columnMapping"],
  ): string[] {
    return (columnMapping ?? [])
      .filter((m) => !!m.propertyName)
      .map((m) => m.propertyName);
  }

  private getMatchingFields(
    importSettings: ImportSettings,
    mappedFields: string[],
  ): string[] {
    if (
      !importSettings.importExisting?.matchExistingByFields ||
      mappedFields.length === 0
    ) {
      return [];
    }

    return importSettings.importExisting.matchExistingByFields.filter((field) =>
      mappedFields.includes(field),
    );
  }

  private applyToExistingEntityIfApplicable(
    importEntity: Entity,
    existingEntities: Entity[],
    mappedFields: string[],
    matchFields: string[],
    importExisting: ImportExistingSettings,
  ): Entity {
    const matchingEntities = this.findMatchingExistingEntities(
      importEntity,
      existingEntities,
      matchFields,
      importExisting,
    );

    if (matchingEntities.length === 0) {
      return importEntity;
    }
    if (matchingEntities.length > 1) {
      // multiple matches found - cannot decide which one to update
      importEntity[ImportExistingService.MULTIPLE_MATCHING_ENTITIES_KEY] =
        matchingEntities.map((e) => e.getId());
      Logging.debug(
        "ImportExistingService: Multiple matching entities found",
        importEntity,
        matchingEntities,
      );
      return importEntity;
    }
    const matchingEntity = matchingEntities[0];

    const importUndo = this.buildImportUndo(
      matchingEntity,
      importEntity,
      mappedFields,
    );
    this.applyImportedValues(matchingEntity, importEntity, mappedFields);
    matchingEntity["_importUndo"] = importUndo;
    return matchingEntity;
  }

  /**
   * The values of the given fields before and after a change (as stored in the database), to undo it later.
   * @param existingEntity the record before the change
   * @param importEntity the record after the change
   */
  buildImportUndo(
    existingEntity: Entity,
    importEntity: Entity,
    mappedFields: string[],
  ): ImportDataChange {
    const undo: ImportDataChange = {};
    for (const key of mappedFields) {
      const schemaField = existingEntity.getSchema().get(key);
      undo[key] = {
        previousValue: this.toStoredFormat(existingEntity[key], schemaField),
        importedValue: this.toStoredFormat(importEntity[key], schemaField),
      };
    }
    return undo;
  }

  /**
   * A value as the undo data stores it in the database (as JSON, e.g. a date as a string),
   * so that it equals the value of undo data loaded from the database.
   * An empty value stays undefined, also for a field with multiple values
   * (which `valueToDatabaseFormat` turns into `[undefined]`, stored as `[null]`).
   */
  private toStoredFormat(value: unknown, schemaField: EntitySchemaField) {
    if (value === undefined) {
      return undefined;
    }
    const databaseValue = this.schemaService.valueToDatabaseFormat(
      value,
      schemaField,
    );
    return databaseValue === undefined
      ? undefined
      : JSON.parse(JSON.stringify(databaseValue));
  }

  /**
   * The value of the undo data in entity format.
   * Undo data stored before empty values were kept undefined holds `[null]` for an empty field with multiple values,
   * which is no valid value (e.g. "[invalid option] null" for a dropdown field).
   */
  private fromStoredFormat(value: unknown, schemaField: EntitySchemaField) {
    if (value === undefined) {
      return undefined;
    }
    if (schemaField.isArray && Array.isArray(value)) {
      value = value.filter((v) => v !== null);
    }
    return this.schemaService.valueToEntityFormat(value, schemaField);
  }

  private applyImportedValues(
    existingEntity: Entity,
    importEntity: Entity,
    mappedFields: string[],
  ): void {
    for (const key of mappedFields) {
      existingEntity[key] = importEntity[key];
    }
  }

  private findMatchingExistingEntities(
    importEntity: Entity,
    existingEntities: Entity[],
    matchFields: string[],
    importExisting: ImportExistingSettings,
  ): Entity[] {
    const rawImportEntity =
      this.schemaService.transformEntityToDatabaseFormat(importEntity);

    return existingEntities.filter((e) =>
      this.entityMatchesImport(e, rawImportEntity, matchFields, importExisting),
    );
  }

  private entityMatchesImport(
    existingEntity: Entity,
    rawImportEntity: any,
    matchFields: string[],
    importExisting: ImportExistingSettings,
  ): boolean {
    let hasAtLeastOneNonEmptyMatch = false;

    const allFieldsMatch = matchFields.every((field) => {
      // Compare the "database formats" (to match complex values like dates)
      const schemaField = existingEntity.getSchema().get(field);
      const rawExistingValue = this.schemaService.valueToDatabaseFormat(
        existingEntity[field],
        schemaField,
      );
      const rawImportValue = rawImportEntity[field];

      const comparison = this.compareFieldValues(
        rawExistingValue,
        rawImportValue,
        importExisting,
      );

      if (comparison === "match") {
        hasAtLeastOneNonEmptyMatch = true;
      }
      return comparison === "match" || comparison === "skip";
    });

    return allFieldsMatch && hasAtLeastOneNonEmptyMatch;
  }

  private compareFieldValues(
    existingValue: any,
    importValue: any,
    importExisting: ImportExistingSettings,
  ): "match" | "no-match" | "skip" {
    const existingIsEmpty = this.isEmptyImportValue(existingValue);
    const importIsEmpty = this.isEmptyImportValue(importValue);

    // If both values are empty, ignore this field for matching
    if (existingIsEmpty && importIsEmpty) {
      return "skip";
    }

    const strict = !!importExisting.strictMatching;
    return isEqual(
      this.normalizeForComparison(existingValue, strict),
      this.normalizeForComparison(importValue, strict),
    )
      ? "match"
      : "no-match";
  }

  /**
   * Bring a value in database format into a form to be compared by value (`isEqual`).
   *
   * Database formats are not always primitives (e.g. `Date` objects of "date" fields
   * or arrays of multi-value fields), which would never be equal by reference (`===`).
   * Unless strict, strings are compared ignoring case and surrounding whitespace,
   * because imported values are trimmed while existing ones may not be.
   */
  private normalizeForComparison(value: any, strict: boolean): any {
    if (Array.isArray(value)) {
      return value.map((v) => this.normalizeForComparison(v, strict));
    }
    if (typeof value === "string" && !strict) {
      return value.trim().toLowerCase();
    }
    return value;
  }

  getImportHistoryForUpdatedEntities(
    savedEntities: Entity[],
    settings: ImportSettings,
  ) {
    return savedEntities
      .filter((e) => e["_importUndo"])
      .map((e) => ({ id: e.getId(), importDataChanges: e["_importUndo"] }));
  }

  /**
   * The record as it was before the import: an updated record without the imported values,
   * or a new record without any values.
   */
  getStateBeforeImport(entity: Entity): Entity {
    const importUndo: ImportDataChange | undefined = entity["_importUndo"];
    if (!importUndo) {
      return stateBeforeCreation(entity);
    }
    const before = entity.copy();
    for (const [field, { previousValue }] of Object.entries(importUndo)) {
      before[field] = this.fromStoredFormat(
        previousValue,
        entity.getSchema().get(field),
      );
    }
    return before;
  }

  async undoImport(item: ImportMetadata) {
    await Promise.all(
      (item.updatedEntities ?? []).map((updated) =>
        this.revertChanges(updated, item.config.entityType).catch(
          ignoreDeletedRecord,
        ),
      ),
    );
  }

  /**
   * Revert the changed fields of a record to their previous value,
   * unless the value has been changed manually in the meantime.
   * @param entityType the type of the record, if its id does not include it
   */
  async revertChanges(
    { id, importDataChanges }: ImportMetadata["updatedEntities"][number],
    entityType = Entity.extractTypeFromId(id),
  ) {
    const entity = await this.entityMapper.load(entityType, id);
    for (const [field, changes] of Object.entries(importDataChanges)) {
      const fieldSchema = entity.getSchema().get(field);
      if (
        isEqual(
          this.toStoredFormat(entity[field], fieldSchema),
          changes.importedValue,
        )
      ) {
        entity[field] = this.fromStoredFormat(
          changes.previousValue,
          fieldSchema,
        );
      }
    }
    await this.entityMapper.save(entity);
  }

  private isEmptyImportValue(value: any): boolean {
    return value === null || value === undefined || value === "";
  }
}

/** Skip a record that was deleted since (there is nothing left to undo), but pass on any other error. */
export function ignoreDeletedRecord(error: { status?: number }): void {
  if (error?.status !== 404) throw error;
}
