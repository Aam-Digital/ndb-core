import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { asArray } from "#src/app/utils/asArray";

/**
 * Special default value config inherit a field from a related entity (source)
 * and keep it updated on this (target) entity.
 */
export interface DefaultValueConfigInheritedField {
  /**
   * EntityType of the related source entity from which the value is inherited from
   *
   * If not defined, the source entity is identified by a field on this (target) entity.
   */
  sourceReferenceEntity?: string;

  /**
   * field ID that holds the reference to the source (parent) entity's ID.
   * This field is either on the current (target) entity (if sourceReferenceEntity is undefined)
   * or on the related entity defined by sourceReferenceEntity.
   *
   * e.g. if a child's field should be updated based on a school's value then
   * this is the field on the school entity of type "entity", holding the child's entity for the relevant relation
   * and the sourceReferenceEntity is "school".
   */
  sourceReferenceField: string;

  /**
   * field ID of the relatedEntity which triggers updates of this value
   */
  sourceValueField: string;

  /**
   * Optional Key-Value map defining "when-then" rules to update the value, where
   * keys are values of the relatedEntity's relatedSourceField and
   * mapped values are the new values of this field that get updated automatically.
   *
   * If not defined, the value is copied unchanged.
   */
  valueMapping?: { [key: string]: string };

  /**
   * How the new value is applied to this field:
   * - "replace" (default): overwrite the existing value
   * - "add": for fields allowing multiple values (isArray) only,
   *   add new values to the existing ones (skipping duplicates);
   *   values removed from a related record are removed too, unless another related record still has them
   */
  aggregation?: "replace" | "add";

  /**
   * For rules where the related records are of the same type as this record (e.g. sub-actions of an action):
   * a new record starts with the value of this field of the record it links to.
   * Later changes of that record are not passed on to it.
   */
  copyToNewRecords?: boolean;
}

/**
 * The inherited-field rule of the field (inheritance or automation rule), if it has one.
 */
function getInheritedFieldRule(
  field: EntitySchemaField | undefined,
): DefaultValueConfigInheritedField | undefined {
  return field?.defaultValue?.mode === "inherited-field"
    ? field.defaultValue.config
    : undefined;
}

/**
 * Whether the field inherits the value of the parent records this record links to in one of its fields
 * (unlike automation rules with a sourceReferenceEntity, which update the value from the side of the related records).
 */
export function isInheritingFromParent(
  field: EntitySchemaField | undefined,
): boolean {
  const rule = getInheritedFieldRule(field);
  return !!rule?.sourceReferenceField && !rule.sourceReferenceEntity;
}

/**
 * Whether the field collects the values of all related records that link to this record
 * (e.g. a school's field collecting the cities of all its children),
 * adding to the existing values instead of replacing them.
 */
export function isCollectingFromLinkedRecords(
  field: EntitySchemaField | undefined,
): boolean {
  const rule = getInheritedFieldRule(field);
  return (
    !!field?.isArray &&
    !!rule?.sourceReferenceEntity &&
    rule.aggregation === "add"
  );
}

/**
 * Whether the reference field of records of the given type links only to records of that same type
 * (e.g. the parent action of an action).
 */
function linksOnlySameType(
  entityType: EntityConstructor,
  referenceFieldId: string | undefined,
): boolean {
  const linkedTypes = asArray(
    entityType.schema.get(referenceFieldId)?.additional,
  );
  return linkedTypes.length === 1 && linkedTypes[0] === entityType.ENTITY_TYPE;
}

/**
 * Whether new records of the given type can start with the value of their parent through this automation rule:
 * the related records are of the same type, and the reference field links only that type
 * (so the parent has this same field to copy).
 */
export function canCopyToNewRecords(
  rule: DefaultValueConfigInheritedField | undefined,
  entityType: EntityConstructor,
): boolean {
  return (
    rule?.sourceReferenceEntity === entityType.ENTITY_TYPE &&
    linksOnlySameType(entityType, rule.sourceReferenceField)
  );
}

/**
 * The rule by which a new record of the given type gets the value of the record it links to (its parent):
 * either inheriting from the parent,
 * or copying the parent's value once for rules updating from related records of the same type.
 */
export function getRuleForNewRecord(
  field: EntitySchemaField | undefined,
  entityType: EntityConstructor,
): DefaultValueConfigInheritedField | undefined {
  const rule = getInheritedFieldRule(field);
  if (isInheritingFromParent(field)) {
    return rule;
  }

  if (rule?.copyToNewRecords && canCopyToNewRecords(rule, entityType)) {
    // the parent is of the same type, so its value of this same field is copied;
    // the rule's source field and value mapping define the update from the sub-records instead
    return {
      sourceReferenceField: rule.sourceReferenceField,
      sourceValueField: field.id,
    };
  }
  return undefined;
}
