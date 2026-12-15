import { ColumnMapping } from "./column-mapping";
import { EntityConstructor } from "../entity/model/entity";
import { DefaultValueConfigInheritedField } from "../../features/inherited-field/inherited-field-config";
import { FormFieldConfig } from "../common-components/entity-form/FormConfig";
import { getConfigsForInheritedMode } from "../../features/inherited-field/inherited-value.service";

/**
 * Helper for the import warning related to inherited fields:
 * existing records keep their inherited values when the import changes their link.
 */

function getInheritanceSourceReferenceFields(
  entityCtor?: EntityConstructor,
): Set<string> {
  if (!entityCtor?.schema) {
    return new Set<string>();
  }

  const fieldConfigs: FormFieldConfig[] = [...entityCtor.schema.entries()].map(
    ([id, field]) => ({ id, ...field }),
  );

  const inheritedConfigs = getConfigsForInheritedMode(fieldConfigs);

  return new Set(
    [...inheritedConfigs.values()]
      .filter((config) => !config?.sourceReferenceEntity)
      .map(
        (config) =>
          (config as DefaultValueConfigInheritedField)?.sourceReferenceField,
      )
      .filter((fieldId): fieldId is string => !!fieldId),
  );
}

export function hasMappedInheritedSourceField(
  entityCtor: EntityConstructor,
  columnMappings: ColumnMapping[],
): boolean {
  if (!columnMappings?.length) {
    return false;
  }

  const sourceReferenceFields = getInheritanceSourceReferenceFields(entityCtor);

  return columnMappings
    .map(({ propertyName }) => propertyName)
    .some(
      (propertyName) =>
        !!propertyName && sourceReferenceFields.has(propertyName),
    );
}
