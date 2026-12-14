import { FormFieldConfig } from "#src/app/core/common-components/entity-form/FormConfig";
import { EntityConstructor } from "#src/app/core/entity/model/entity";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import {
  getEmbeddedFieldLabel,
  resolveEmbeddedField,
} from "#src/app/core/entity/schema/embedded-schema-field.util";
import { RelatedEmbeddedFieldConfig } from "./display-related-embedded-field.component";

/**
 * The column of a property inside an embedded field (e.g. "created.at", or "contactPersons.role"),
 * showing that property of the record's embedded entries through the {@link DisplayRelatedEmbeddedFieldComponent}.
 * Undefined for other columns and for columns that bring their own view component.
 *
 * @param linkProps only show the entries that link the record to the entity of a details view
 *          (see {@link RelatedEmbeddedFieldConfig}).
 *          The column is then labelled by the inner field alone (e.g. "Role" of the parent at each record),
 *          otherwise by both fields (e.g. "Created -> Date").
 */
export function toEmbeddedFieldColumn(
  schemaService: EntitySchemaService,
  entityType: EntityConstructor,
  column: FormFieldConfig,
  linkProps?: string[],
): FormFieldConfig | undefined {
  const ref =
    typeof column?.id === "string" && !column.viewComponent
      ? resolveEmbeddedField(schemaService, entityType, column.id)
      : undefined;
  if (!ref) {
    return undefined;
  }
  const innerField = schemaService.addSchemaToFormField(
    { id: ref.innerProp },
    ref.innerSchema,
  );
  const additional: RelatedEmbeddedFieldConfig = {
    ...(typeof column.additional === "object" ? column.additional : {}),
    outerProp: ref.outerProp,
    linkProps,
    innerField,
  };
  return {
    ...(linkProps
      ? { label: innerField.label, labelShort: innerField.labelShort }
      : { label: getEmbeddedFieldLabel(ref) }),
    description: innerField.description,
    dataType: innerField.dataType,
    ...column,
    viewComponent: "DisplayRelatedEmbeddedField",
    // the value to sort by is that of the whole field, not of the entries shown
    // (all of an embedded table, or only those linking the parent entity)
    noSorting: column.noSorting || ref.isArray || !!linkProps,
    additional,
  };
}
