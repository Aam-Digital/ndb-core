import { AbstractControl } from "@angular/forms";
import { EntitySchemaField } from "../entity/schema/entity-schema-field";
import { EntityForm } from "#src/app/core/common-components/entity-form/entity-form";
import { Entity } from "../entity/model/entity";
import { Type } from "@angular/core";
import { DefaultValueHint } from "./default-value-service/default-value.service";
import { FormFieldConfig } from "../common-components/entity-form/FormConfig";

/**
 * A special strategy to define and set default values, which can be used by the DefaultValueService,
 * e.g. dynamic placeholders or inherited values.
 */
export abstract class DefaultValueStrategy {
  /**
   * The mode identifying this strategy in the config and admin UI.
   */
  abstract mode: string;

  /**
   * The Admin UI component and details.
   */
  abstract getAdminUI(): Promise<AdminDefaultValueContext>;

  /**
   * Calculate the default value of a field for a new record, according to the custom strategy.
   * This is the central function defining the default value,
   * which the DefaultValueService sets to the new record before a form is created for it.
   * @param record The new record, to calculate values that depend on its other fields.
   * @param fieldConfig The field configuration of this entity field.
   * @return the default value (in entity format) or `undefined` if there is none
   */
  abstract getDefaultValue(
    record: Entity,
    fieldConfig: EntitySchemaField,
  ): Promise<unknown>;

  /**
   * Keep the default value of a field up to date while a new record is edited in a form,
   * for strategies whose value depends on what the user enters in other fields.
   * Only called for fields that were empty before their default value was set.
   * @param targetFormControl The form control of the field to update.
   * @param fieldConfig The field configuration of this entity field.
   * @param form The overall entity form, including all related fields to support complex, interrelated value calculations.
   */
  async watchDefaultValue(
    targetFormControl: AbstractControl<any, any>,
    fieldConfig: EntitySchemaField,
    form: EntityForm<any>,
  ): Promise<void> {
    // most default values do not depend on other fields, so there is nothing to watch by default
  }

  async initEntityForm<T extends Entity>(form: EntityForm<T>): Promise<void> {}

  /**
   * Get details about the status and context of a default value field to display to the user.
   * This may read signals of details that are loaded asynchronously,
   * so call it in a reactive context (e.g. a `computed`) to get updates once they are loaded.
   * @param form
   * @param field
   */
  getDefaultValueUiHint<T extends Entity>(
    form: EntityForm<T>,
    field: FormFieldConfig,
  ): DefaultValueHint | undefined {
    return undefined;
  }
}

/**
 * Details required to display the admin UI for a default value strategy.
 */
export interface AdminDefaultValueContext {
  mode: string;
  component: Type<any>;
  icon: string;
  description: string;
}
