/*
 *     This file is part of ndb-core.
 *
 *     ndb-core is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     ndb-core is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU General Public License for more details.
 *
 *     You should have received a copy of the GNU General Public License
 *     along with ndb-core.  If not, see <http://www.gnu.org/licenses/>.
 */

import type { ValidatorFn } from "@angular/forms";
import { EntitySchemaField } from "../schema/entity-schema-field";
import { Entity, EntityConstructor } from "../model/entity";
import { asArray } from "../../../utils/asArray";
import { splitArrayValue } from "../../import/split-array-value";
import type { ColumnMapping } from "../../import/column-mapping";
import type { ImportProcessingContext } from "../../import/import-processing-context";
// type-only: filters.ts pulls in ListFilterComponent, which must not be loaded here
import type { DataFilter } from "../../filter/filters/filters";

/**
 * A single column mapped to a target field during import, with the raw cell
 * value from the current row.
 */
export interface ColumnImportInput {
  mapping: ColumnMapping;
  rawCell: unknown;
}

/**
 * State shared by all `resolveValue` calls of one export run.
 */
export interface ExportContext {
  /** Readable names of referenced entities, so each one is loaded only once per export. */
  entityNameCache: Map<string, Promise<string>>;
}

/**
 * Definition of an export column contributed by a datatype.
 *
 * Each datatype's `getExportColumns` returns an array of these,
 * fully controlling which CSV columns a field produces.
 */
export interface ExportColumnMapping<EntityType = any> {
  /**
   * Suffix appended to the source field id to build the final export column key.
   * Use an empty string for the primary/default column.
   */
  keySuffix: string;

  /**
   * Human-readable header shown in the exported CSV.
   */
  label: string;

  /**
   * Whether this column is selected by default in the export dialog when its field
   * is shown in the list (default: true).
   * Set to false for detail columns that are offered but rarely needed.
   */
  preselect?: boolean;

  /**
   * Resolve the value for this export column.
   */
  resolveValue: (
    value: EntityType,
    schemaField: EntitySchemaField,
    context?: ExportContext,
  ) => Promise<any> | any;
}

/** see {@link DefaultDatatype.storedFormat} */
export type StoredFormat = "as-is" | "serialized" | "id";

/**
 * The Mango condition matching the given document path against any of the reference ids.
 * It covers both shapes the value may have been stored in, the id itself or an array
 * containing it, because `$in` also matches any element of an array
 * (in CouchDB's `_find` as well as in pouchdb-find).
 */
export function referenceIdCondition(
  path: string,
  referencedIds: string[],
): DataFilter<any> {
  return { [path]: { $in: referencedIds } };
}

/**
 * Extend this class to define new data types (i.e. for properties of entities)
 * and provide your implementation using Angular DI:
 * `{ provide: DefaultDatatype, useClass: MyCustomDatatype, multi: true },`
 *
 * This class is also used as the default fallback Datatype for the EntitySchemaService that keeps values unchanged between database and entity instance.
 * This type is automatically used whenever no fitting Datatype can be found for that config or TypeScript type.
 */
export class DefaultDatatype<EntityType = any, DBType = any> {
  /**
   * Key for this datatype that must be specified in the DatabaseField annotation to use this transformation.
   *
   * for example `@DatabaseField({dataType: 'foo'}) myField` will trigger the datatype implementation with `name` "foo".
   *
   * If you set the name to a TypeScript type, class properties with this type will automatically use
   * that EntitySchemaDatatype without the need to explicitly state the dataType config in the annotation
   * (e.g. `@DatabaseField() myField: string` is triggering the EntitySchemaDatatype with `name` "string".
   */
  static dataType: string = "";

  /**
   * Detect the first field of the given datatype(s) in an entity's schema.
   *
   * Scans the schema for a field whose `dataType` matches one of the provided strings
   * and returns its property name.
   *
   * Subclasses typically override this without the extra `dataTypes` parameter,
   * forwarding their own relevant datatype identifiers.
   *
   * @param entityOrType An entity instance or entity constructor to inspect.
   * @param dataTypes One or more datatype identifiers to match against.
   * @returns The field name of the first matching field, or `undefined` if none is found.
   */
  static detectFieldInEntity(
    entityOrType: Entity | EntityConstructor,
    dataTypes: string | string[],
  ): string | undefined {
    const fields = this.detectAllFieldsInEntity(entityOrType, dataTypes);
    return fields.length > 0 ? fields[0].fieldId : undefined;
  }

  /**
   * Detect all fields of the given datatype(s) in an entity's schema.
   *
   * @param entityOrType An entity instance or entity constructor to inspect.
   * @param dataTypes One or more datatype identifiers to match against.
   * @returns Array of matching fields with their id and schema definition.
   */
  static detectAllFieldsInEntity(
    entityOrType: Entity | EntityConstructor,
    dataTypes: string | string[],
  ): { fieldId: string; schemaField: EntitySchemaField }[] {
    dataTypes = asArray(dataTypes);

    const schema =
      "schema" in entityOrType
        ? (entityOrType as EntityConstructor).schema
        : entityOrType.getConstructor().schema;

    const result: { fieldId: string; schemaField: EntitySchemaField }[] = [];
    for (const [fieldId, field] of schema.entries()) {
      if (dataTypes.includes(field.dataType)) {
        result.push({ fieldId, schemaField: field });
      }
    }
    return result;
  }

  /**
   * Whether this datatype allows multiple values to be mapped to the same entity field
   * during import.
   */
  readonly importAllowsMultiMapping: boolean = false;

  /**
   * Whether a value is one of a list of options (like a dropdown option or a linked record),
   * so that a condition on the field can match any of several selected values.
   */
  readonly offersOptions: boolean = false;

  /**
   * Validators that every value of this datatype has to pass in entity forms,
   * in addition to the `validators` configured for the field.
   */
  readonly internalValidators: ValidatorFn[] = [];

  get dataType(): string {
    return (this.constructor as typeof DefaultDatatype).dataType;
  }

  /**
   * How the database format of a value relates to the value the entity holds,
   * which conditions on the field depend on (see the README of the filter module):
   * - `"as-is"`: the database holds the value as the entity does (also a link to a record, which is the id on both sides)
   * - `"serialized"`: the database holds a text for an object of the entity (like a `Date`),
   *   so a condition on a property of the value (like `dateOfBirth.age`) can only be matched against the entity, in memory
   * - `"id"`: the database holds only the id of the object of the entity (a dropdown option),
   *   so a condition on `<field>.id` means that id in the database format
   */
  static readonly storedFormat: StoredFormat = "as-is";
  get storedFormat(): StoredFormat {
    return (this.constructor as typeof DefaultDatatype).storedFormat;
  }

  /**
   * The human-readable name for this dataType, used in config UIs.
   */
  static label: string = $localize`:datatype-label:any`;
  get label(): string {
    return (this.constructor as typeof DefaultDatatype).label;
  }

  /**
   * The default component how this datatype should be displayed in lists and forms.
   *
   * The edit component has to be a registered component. Components that are registered contain the `DynamicComponent`
   * decorator
   */
  viewComponent = "DisplayText";
  editComponent = "EditText";

  /**
   * Transformation function taking a value in the format that is used in entity instances and returning the value
   * in the format used in database objects.
   *
   * @param value The value (in Entity format) to be transformed
   * @param schemaField The EntitySchemaField configuration providing details of how the value should be transformed.
   *          This can be set as a parameter to the `@DatabaseField()` annotation in Entity classes.
   * @param parent The full entity instance this value is part of (e.g. to allow cross-related transformations)
   */
  transformToDatabaseFormat(
    value: EntityType,
    schemaField?: EntitySchemaField,
    parent?: Entity,
  ): DBType {
    return value as any;
  }

  /**
   * Transformation function taking a value in the format that is used in database objects and returning the value
   * in the format used in entity instances.
   *
   * @param value The value (in database format) to be transformed
   * @param schemaField The EntitySchemaField configuration providing details of how the value should be transformed.
   *          This can be set as a parameter to the `@DatabaseField()` annotation in Entity classes.
   * @param parent The full entity instance this value is part of (e.g. to allow cross-related transformations)
   */
  transformToObjectFormat(
    value: DBType,
    schemaField?: EntitySchemaField,
    parent?: any,
  ): EntityType {
    return value as any;
  }

  /**
   * The function used to map values from the import data to values in the entities to be created.
   * @param val The value from an imported cell to be mapped
   * @param schemaField The schema field definition for the target property into which the value is mapped
   * @param additional config as returned by the configComponent
   * @param importProcessingContext an object that the datatype can use to store any relevant context across multiple calls
   *                                to share information across processing of multiple columns and rows.
   */
  async importMapFunction(
    val: any,
    schemaField: EntitySchemaField,
    additional?: any,
    importProcessingContext?: any,
  ): Promise<EntityType> {
    return this.transformToObjectFormat(val, schemaField);
  }

  /**
   * Map all columns mapped to one target field to the value(s) stored there.
   *
   * ImportService calls this once per target field per row with every column
   * mapped to that field. The default handles trimming and array splitting and
   * delegates each individual value to {@link importMapFunction}. Datatypes that
   * need to consider several columns together (e.g. matching an entity by more
   * than one property) override this.
   *
   * @param schemaField the target property the value(s) are imported into
   * @param columns every column mapped to this field, with its raw cell value
   * @param importProcessingContext shared context across columns and rows
   * @returns the value to store: a single value (isArray=false) or array
   *   (isArray=true), or undefined if nothing was mapped
   */
  async importMatchField(
    schemaField: EntitySchemaField,
    columns: ColumnImportInput[],
    importProcessingContext?: ImportProcessingContext,
  ): Promise<unknown> {
    let value: unknown;
    // if several columns map to the same field, the last one with a value wins
    for (const column of columns) {
      const mapped = await this.mapColumnValue(
        schemaField,
        column,
        importProcessingContext,
      );
      if (mapped !== undefined) {
        value = mapped;
      }
    }
    return value;
  }

  /**
   * Map a single column's raw cell to this field's value: trim and (for array
   * fields) split the cell, then delegate each value to {@link importMapFunction}.
   */
  private async mapColumnValue(
    schemaField: EntitySchemaField,
    { mapping, rawCell }: ColumnImportInput,
    importProcessingContext?: ImportProcessingContext,
  ): Promise<unknown> {
    if (rawCell === undefined || rawCell === null) {
      return undefined;
    }
    const additionalSettings =
      importProcessingContext?.importSettings?.additionalSettings;

    let val: unknown = rawCell;
    const shouldTrim =
      typeof val === "string" &&
      schemaField.trim !== false &&
      additionalSettings?.trimValues !== false;
    if (shouldTrim) {
      val = (val as string).trim();
    }

    const shouldSplit =
      schemaField.isArray && (mapping.additional?.enableSplitting ?? true);
    if (!shouldSplit) {
      return this.importMapFunction(
        val,
        schemaField,
        mapping.additional,
        importProcessingContext,
      );
    }

    // split the cell and map each item individually
    const separator = additionalSettings?.multiValueSeparator ?? ",";
    const mapped: unknown[] = [];
    for (const rawValue of splitArrayValue(val, separator)) {
      const item = await this.importMapFunction(
        rawValue,
        { ...schemaField, isArray: false },
        mapping.additional,
        importProcessingContext,
      );
      if (item !== undefined && item !== null && item !== "") {
        mapped.push(item);
      }
    }
    return [...new Set(mapped)];
  }

  /**
   * A component to be rendered inline to configure the import transformation
   * (e.g. defining a format or value mapping).
   *
   * The component receives inputs:
   * `col`, `rawData`, `entityType`, `otherColumnMappings`, `additionalSettings`, `onColumnMappingChange`
   */
  importConfigComponent?: string;

  /**
   * Name in the `ComponentRegistry` of the admin component that edits the `additional` config
   * of a field of this datatype (see `AdditionalConfigComponent`).
   * Without one, the field editor offers no settings for `additional`.
   */
  additionalConfigComponent?: string;

  /**
   * Explains the `additional` config of this datatype to admins,
   * passed to the {@link additionalConfigComponent} as its `description`.
   */
  additionalConfigDescription?: string;

  /**
   * Whether a field of this datatype is unusable without its `additional` config
   * (e.g. a dropdown without a set of options, a link without a record type).
   *
   * The field editor then requires it, independently of the settings component:
   * that component is loaded asynchronously, so a field could otherwise be saved
   * before it appears, or if it fails to load at all.
   */
  additionalConfigRequired: boolean = false;

  /**
   * A dialog component in which the import transformation is configured
   * (see {@link MappingDialogData} for the data it receives).
   *
   * Datatypes that require such a dialog get it opened automatically
   * as soon as the user maps a column to one of their fields,
   * so that the suggested settings are reviewed and confirmed rather than silently skipped.
   */
  importConfigDialog?: string;

  /**
   * Return the (potentially adjusted) schema field for this datatype.
   *
   * Called when schema fields are set up (e.g. from config),
   * allowing the datatype to normalize or fill in required settings.
   *
   * Override this in a subclass to enforce constraints
   * (e.g. always setting `isArray: true`).
   *
   * @param schemaField The current schema field definition
   * @returns The schema field to use (default: unchanged)
   */
  normalizeSchemaField(schemaField: EntitySchemaField): EntitySchemaField {
    return schemaField;
  }

  /**
   * Export columns for a field using this datatype.
   *
   * Each returned column contributes a CSV header and its own value resolver.
   * The returned `keySuffix` is appended to the field id to form the exported column key.
   *
   * The default implementation returns a single column with the raw field value.
   * Readable formatting can be applied by callers during CSV transformation.
   * Override this to provide custom or additional columns (e.g. entity references
   * can add a human-readable name column alongside the ID column).
   */
  getExportColumns(
    schemaField: EntitySchemaField,
  ): ExportColumnMapping<EntityType>[] {
    if (!schemaField.label) {
      return [];
    }
    return [
      {
        keySuffix: "",
        label: schemaField.label,
        resolveValue: (value) => value,
      },
    ];
  }

  /**
   * A day ("YYYY-MM-DD") that a condition compares a value with (`$gte`, `$gt`, `$lte`, `$lt`), in the database format,
   * so that the database compares by day like the matching in memory does.
   *
   * @param atEndOfDay whether the value is compared with the end of the day (`$lte`, `$gt`) instead of its start
   */
  toStoredDayBound(day: string, atEndOfDay: boolean): unknown {
    return day;
  }

  /** A day ("YYYY-MM-DD") as a value of this datatype in the database format, e.g. to pre-fill a field with the day a condition requires. */
  toStoredDay(day: string): unknown {
    return day;
  }

  /**
   * Return a comparable primitive for sorting this field's value in a list column.
   * Return `undefined` to fall through to the default sort logic.
   * Override this in datatypes that store arrays or complex objects where the
   * raw value cannot be sorted meaningfully.
   */
  sortValue(_fieldValue: EntityType): number | string | undefined {
    return undefined;
  }

  /**
   * (Partially) anonymize to "retain-anonymized" for reporting purposes without personal identifiable information.
   * @param value The original value to be anonymized
   */
  async anonymize(
    value: EntityType,
    schemaField: EntitySchemaField,
    parent: any,
  ): Promise<any> {
    return undefined;
  }
}
