import { ValidatorFn } from "@angular/forms";
import { Entity } from "../../../entity/model/entity";
import { DefaultDatatype } from "../../../entity/default-datatype/default.datatype";
import { EntitySchemaField } from "../../../entity/schema/entity-schema-field";
import { FormFieldConfig } from "../FormConfig";
import { FormValidatorConfig } from "./form-validator-config";
import { AsyncPromiseValidatorFn } from "./validator-types";

/** the field (of a record) that a validator is built for */
export interface ValidatorContext {
  /** the record that the form is editing */
  entity: Entity;
  /** the field's config as in the form (extended from the schema), e.g. for the record types a link field offers */
  field?: FormFieldConfig;
  /** false if the form does not edit one single record (e.g. in bulk edit), so there is no record to compare with */
  singleRecord: boolean;
  /** the whole `validators` config of the field, for rules that also read the setting of another rule */
  config: FormValidatorConfig;
}

/** what the config of a rule can be checked against (see {@link FieldValidator.validateConfig}) */
export interface ConfigValidationContext {
  /** the record type that the checked field belongs to */
  entityType: string;
  /**
   * the fields of a record type as far as they are known while a config is checked
   * (those of its code and of the checked config), `undefined` for an unknown record type
   */
  fieldsOf: (
    entityType: string,
  ) => ReadonlyMap<string, EntitySchemaField> | undefined;
  /** the record types that can be the profile of a user account (`enableUserAccounts`) */
  userProfileTypes: string[];
}

/**
 * A validation rule that admins can configure for a field, under its {@link FieldValidator.key} in the field's `validators`.
 *
 * Extend this class and register the implementation in a module imported by the AppModule:
 * `{ provide: FieldValidator, useClass: MyValidator, multi: true }`.
 * See the README of this folder.
 */
export abstract class FieldValidator<Config = unknown> {
  /** key of the rule in a field's `validators` config */
  static readonly key: string;

  get key(): string {
    return (this.constructor as typeof FieldValidator).key;
  }

  /** name of the rule in the admin "Validation" tab, in its list and in the dropdown "Add validation rule" */
  abstract readonly label: string;

  /** explains the rule to admins, as the help text next to its name */
  readonly description?: string;

  /**
   * Name in the `ComponentRegistry` of the admin component that edits the rule's setting
   * (see `ValidatorSettingComponent`). Without one, the rule is only switched on or off (the setting is `true`).
   */
  readonly configComponent?: string;

  /** the datatypes the rule is offered for, including their subtypes; empty for all datatypes */
  readonly datatypesSupported: (abstract new (
    ...args: any[]
  ) => DefaultDatatype)[] = [];

  /**
   * Whether an error of the rule only warns, so that users can still save after confirming it:
   * "optional" if admins can make it a warning, "always" or "never".
   * A rule that never warns runs as a sync validator, so its {@link build} must not return a promise.
   */
  readonly warning: "optional" | "always" | "never" = "optional";

  /**
   * The check is expensive (e.g. it loads records), so the field is only checked when the user leaves it,
   * not on every change of its value.
   */
  readonly checkOnBlur: boolean = false;

  /** the rule compares the field's value across records or reads its schema, so it is not built without a field id */
  readonly requiresFieldId: boolean = false;

  /** whether the rule works for an inner field of an embedded table, which is not a record of its own */
  readonly supportedInEntries: boolean = true;

  /**
   * Angular's own validator that form fields look for (e.g. `Validators.required` marks a field as required),
   * added to the field as it is, next to the rule's check. Only for a rule whose {@link warning} is "never".
   */
  readonly angularValidator?: ValidatorFn;

  /** whether the configured value switches the rule off (by default `false`, `null` or an empty text, e.g. `required: false`) */
  isSwitchedOff(value: Config): boolean {
    return (
      value === false || value === null || value === undefined || value === ""
    );
  }

  /** whether the rule is offered for a field of the given datatype */
  appliesTo(datatype: DefaultDatatype, _field: EntitySchemaField): boolean {
    return (
      this.datatypesSupported.length === 0 ||
      this.datatypesSupported.some((type) => datatype instanceof type)
    );
  }

  /**
   * The validator for the configured value (sync or returning a promise), or `null` if it cannot be built.
   * Not called for a value that switches the rule off (see {@link isSwitchedOff}),
   * nor without `context.field.id` if the rule {@link requiresFieldId}.
   */
  abstract build(
    value: Config,
    context: ValidatorContext,
  ): ValidatorFn | AsyncPromiseValidatorFn | null;

  /** the readable message for an error of the rule (by default the `errorMessage` it carries) */
  message(error: unknown): string | undefined {
    return (error as { errorMessage?: string } | undefined)?.errorMessage;
  }

  /** other fields of the record the rule reads, so that the field is checked again when one of them changes */
  dependsOn(_value: Config): string[] {
    return [];
  }

  /**
   * Problems of the rule's config for the given field, which admins are told about when saving the config.
   * @param _context to check references to other fields
   */
  validateConfig(
    _value: Config,
    _field: EntitySchemaField,
    _datatype: DefaultDatatype,
    _context?: ConfigValidationContext,
  ): string[] {
    return [];
  }
}
