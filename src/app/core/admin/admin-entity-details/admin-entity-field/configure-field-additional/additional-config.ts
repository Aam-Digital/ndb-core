import { FormControl } from "@angular/forms";
import { DynamicFormControlComponent } from "#src/app/core/admin/admin-widget-dialog/dynamic-form-control.interface";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { EntityConstructor } from "#src/app/core/entity/model/entity";

/**
 * An admin component that edits the `additional` config of a field in the field editor
 * (named in `DefaultDatatype.additionalConfigComponent` and registered in the `ComponentRegistry`).
 *
 * It edits the whole `additional` value through the `formControl` (an unset config is `null`),
 * so that the shape of `additional` stays known only to its datatype.
 * The editor also passes the inputs of {@link AdditionalConfigInputs}; a component declares the ones it needs.
 */
export type AdditionalConfigComponent<T> = DynamicFormControlComponent<T>;

/** The inputs that the field editor gives to the `additional` config component of a datatype. */
export interface AdditionalConfigInputs<T = unknown> {
  /** the `additional` config of the field (`null` if it is not set) */
  formControl: FormControl<T | null>;
  /** explains the config to admins (`DefaultDatatype.additionalConfigDescription`) */
  description?: string;
  /** the field that is edited, as currently selected in the editor (e.g. its label) */
  field: EntitySchemaField;
  /** the record type the field belongs to */
  entityType?: EntityConstructor;
}
