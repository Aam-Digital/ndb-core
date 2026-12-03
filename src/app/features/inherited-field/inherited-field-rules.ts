import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { DefaultValueConfigInheritedField } from "./inherited-field-config";
import { asArray } from "#src/app/utils/asArray";
import { AffectedRule } from "./automated-field-update/automated-field-update.types";

/**
 * An inheritance or automation rule, described as a data flow from its source to its target field.
 *
 * Both kinds are stored in the config of the target field. They differ only in where the link field is:
 * - "inherit": on the target record, linking to the source record (e.g. a child's "School")
 * - "automation": on the source record, linking to the target record (e.g. a child's "School" updating the school)
 */
export interface InheritedFieldRule extends AffectedRule {
  kind: "inherit" | "automation";

  /** the entity type whose field passes on its value */
  sourceType: string;
}

/**
 * All inheritance and automation rules defined in the field schemas of the registered entity types.
 * Rules whose source entity type cannot be determined are skipped.
 */
export function getInheritedFieldRules(
  entityRegistry: EntityRegistry,
): InheritedFieldRule[] {
  return [...entityRegistry.values()].flatMap((entityType) =>
    [...entityType.schema.entries()]
      .filter(([, field]) => field.defaultValue?.mode === "inherited-field")
      .flatMap(([fieldId, field]) =>
        toInheritedFieldRules({
          rule: field.defaultValue.config as DefaultValueConfigInheritedField,
          entityType,
          fieldId,
        }),
      ),
  );
}

/**
 * The rules that pass on a field of the given entity type to other records.
 * @param fieldId only the rules passing on this field (all fields if not given)
 */
export function getRulesWithSource(
  entityRegistry: EntityRegistry,
  sourceType: EntityConstructor,
  fieldId?: string,
): InheritedFieldRule[] {
  return getInheritedFieldRules(entityRegistry).filter(
    (r) =>
      r.sourceType === sourceType.ENTITY_TYPE &&
      (fieldId === undefined || r.rule.sourceValueField === fieldId),
  );
}

/**
 * The rule as data flow, once for each entity type that can be its source.
 */
function toInheritedFieldRules(
  affectedRule: AffectedRule,
): InheritedFieldRule[] {
  const { rule, entityType } = affectedRule;
  if (!rule?.sourceReferenceField) {
    return [];
  }

  if (rule.sourceReferenceEntity) {
    return [
      {
        ...affectedRule,
        kind: "automation",
        sourceType: rule.sourceReferenceEntity,
      },
    ];
  }

  const linkField = entityType.schema.get(rule.sourceReferenceField);
  if (linkField?.dataType !== "entity" || !linkField.additional) {
    return [];
  }
  return asArray(linkField.additional).map((sourceType: string) => ({
    ...affectedRule,
    kind: "inherit",
    sourceType,
  }));
}
