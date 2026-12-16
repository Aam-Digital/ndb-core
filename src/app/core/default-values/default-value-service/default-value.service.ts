import { inject, Injectable } from "@angular/core";
import { Entity } from "../../entity/model/entity";
import { EntityForm } from "#src/app/core/common-components/entity-form/entity-form";
import { FormFieldConfig } from "../../common-components/entity-form/FormConfig";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { DefaultValueStrategy } from "../default-value-strategy.interface";
import { Logging } from "../../logging/logging.service";
import { isEmptyValue } from "#src/app/utils/is-empty-value";
import { AbstractControl, FormControl } from "@angular/forms";

/**
 * Handle default values like the current date or user for forms when editing an Entity.
 */
@Injectable({
  providedIn: "root",
})
export class DefaultValueService {
  private defaultValueStrategies: DefaultValueStrategy[] = inject(
    DefaultValueStrategy,
  ) as unknown as DefaultValueStrategy[];

  /**
   * Set the default values of the empty fields of a new record,
   * before a form is created for it, so that the form shows them as its initial values.
   * Fields that are not part of the form get their default value as well,
   * so that it is saved with the record.
   * @param entity The new record (modified by this).
   * @param formFields The fields of the form (overriding the default values configured in the schema).
   * @param includeFieldsOutsideForm Whether also the record's other fields get their default value
   *   (false if the form does not edit one single record, e.g. in bulk edit).
   * @return the fields that were empty, whose default value is kept up to date while editing the form (see {@link handleEntityForm})
   */
  async applyDefaultValues(
    entity: Entity,
    formFields: FormFieldConfig[],
    includeFieldsOutsideForm = true,
  ): Promise<FormFieldConfig[]> {
    if (!entity.isNew) {
      return [];
    }

    const fieldConfigs = includeFieldsOutsideForm
      ? [...formFields, ...getFieldsOutsideForm(entity, formFields)]
      : formFields;
    const emptyFields = fieldConfigs.filter(
      (field) =>
        field.defaultValue &&
        // a value already set (also `0` or `false`) is not overwritten by a default value
        isEmptyValue(entity[field.id]) &&
        this.getStrategy(field),
    );
    await Promise.all(
      emptyFields.map(async (field) => {
        try {
          const value = await this.getStrategy(field).getDefaultValue(
            entity,
            field,
          );
          if (value !== undefined) {
            entity[field.id] = value;
          }
        } catch (error) {
          // a bug, but the form can still be used without this default value
          Logging.error("Could not calculate the default value", error, {
            field: field.id,
            mode: field.defaultValue.mode,
          });
        }
      }),
    );
    return emptyFields;
  }

  /**
   * Initialize the default value strategies for a form
   * and keep the default values of its new record up to date while the form is edited
   * (also of fields that are not part of the form, whose value is updated in the form's record).
   * @param form
   * @param fieldsWithDefaultValue The fields that got their default value set (see {@link applyDefaultValues}).
   */
  async handleEntityForm<T extends Entity>(
    form: EntityForm<T>,
    fieldsWithDefaultValue: FormFieldConfig[],
  ): Promise<void> {
    if (form.fieldConfigs?.length > 0) {
      for (const strategy of this.defaultValueStrategies) {
        await strategy.initEntityForm(form);
      }
    }

    if (!form.entity.isNew) {
      return;
    }
    await Promise.all(
      fieldsWithDefaultValue.map((field) =>
        this.getStrategy(field)?.watchDefaultValue(
          form.formGroup.get(field.id) ??
            this.createControlOutsideForm(form, field.id),
          field,
          form,
        ),
      ),
    );
  }

  /**
   * A form control for a field that is not part of the form,
   * writing its value to the form's record, which is saved with the values of the form.
   */
  private createControlOutsideForm<T extends Entity>(
    form: EntityForm<T>,
    fieldId: string,
  ): AbstractControl {
    const control = new FormControl(form.entity[fieldId]);
    form.watcher.set(
      "defaultValueOutsideForm_" + fieldId,
      control.valueChanges.subscribe((value) => (form.entity[fieldId] = value)),
    );
    return control;
  }

  private getStrategy(
    fieldConfig: EntitySchemaField,
  ): DefaultValueStrategy | undefined {
    const strategy = this.defaultValueStrategies.find(
      (s) => s.mode === fieldConfig.defaultValue?.mode,
    );
    if (!strategy) {
      // a config problem, not a bug: admins are warned when saving the config (see ConfigValidationService)
      Logging.debug("DefaultValue strategy not found", {
        field: fieldConfig.id,
        mode: fieldConfig.defaultValue?.mode,
      });
    }
    return strategy;
  }

  getDefaultValueUiHint<T extends Entity>(
    form: EntityForm<T>,
    fieldId: string,
  ): DefaultValueHint | EmptyDefaultValueHint | undefined {
    if (!form) {
      return;
    }

    const fieldConfig = form?.fieldConfigs?.find((x) => x.id === fieldId);
    const strategy = this.defaultValueStrategies.find(
      (s) => s.mode === fieldConfig?.defaultValue?.mode,
    );

    return strategy?.getDefaultValueUiHint(form, fieldConfig);
  }
}

export type DefaultValueHint = FullDefaultValueHint | EmptyDefaultValueHint;

/**
 * Why linked records provide no value to inherit:
 * - "conflict": they have different values
 * - "unavailable": some of them could not be loaded (e.g. no permission to read them)
 */
export type NoCommonValueReason = "conflict" | "unavailable";

/**
 * Details of the source for an "inherited" default value in a field,
 * used to display context to the user about this.
 */
export interface FullDefaultValueHint {
  isInSync: boolean;
  inheritedFromType: string;
  inheritedFromField: string;

  syncFromParentField: () => void;

  /**
   * The value is collected from all records of the inheritedFromType
   * that link to this record in their inheritedFromField
   * (rather than inherited from a single parent record selected in this record's inheritedFromField).
   */
  isCollectedFromLinkedRecords?: boolean;

  noCommonValue?: undefined;
  updatedFromType?: never;

  isEmpty?: false;
  isLoading?: false;
}

/**
 * Reduced "DefaultValueHint" if no referenced parent entity is selected but a rule to inherit values is configured.
 */
export interface EmptyDefaultValueHint {
  inheritedFromField: string;
  isEmpty: true;

  /**
   * Parent records are linked but they provide no value in common to inherit.
   */
  noCommonValue?: NoCommonValueReason;

  /**
   * Parent records are linked but still being loaded.
   */
  isLoading?: boolean;

  /**
   * The value is updated from the records of this type that link to this record (in inheritedFromField),
   * when their value changes (an automation rule, e.g. replacing the value or collecting values while there are none yet).
   */
  updatedFromType?: string;

  isInSync?: undefined;
  inheritedFromType?: undefined;
  syncFromParentField?: undefined;
  isCollectedFromLinkedRecords?: false;
}

/**
 * The fields of the record's schema that are not part of the form.
 */
function getFieldsOutsideForm(
  entity: Entity,
  formFields: FormFieldConfig[],
): FormFieldConfig[] {
  const formFieldIds = new Set(formFields.map((field) => field.id));
  return [...entity.getSchema()]
    .filter(([id]) => !formFieldIds.has(id))
    .map(([id, schemaField]) => ({ ...schemaField, id }));
}
