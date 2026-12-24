import {
  Component,
  computed,
  Signal,
  DestroyRef,
  inject,
  OnInit,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from "@angular/core";
import { EntityConstructor } from "../../../entity/model/entity";
import { isEmbeddedEntityType } from "../../../entity/model/embedded-entity";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { DialogCloseComponent } from "../../../common-components/dialog-close/dialog-close.component";
import { MatInputModule } from "@angular/material/input";
import {
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from "@angular/forms";
import { EntitySchemaField } from "../../../entity/schema/entity-schema-field";
import { MatTabsModule } from "@angular/material/tabs";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { AdminDisplayConditionButtonComponent } from "../../building-blocks/admin-display-condition-button/admin-display-condition-button.component";
import { MatTooltipModule } from "@angular/material/tooltip";
import { BasicAutocompleteComponent } from "../../../common-components/basic-autocomplete/basic-autocomplete.component";
import { DefaultDatatype } from "../../../entity/default-datatype/default.datatype";
import { ConfigurableEnumDatatype } from "../../../basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype";
import { EntityDatatype } from "../../../basic-datatypes/entity/entity.datatype";
import { SchemaEmbedDatatype } from "../../../basic-datatypes/schema-embed/schema-embed.datatype";
import { FileDatatype } from "#src/app/features/file/file.datatype";
import { EntityRegistry } from "../../../entity/database-entity.decorator";
import { EntityConfigService } from "../../../entity/entity-config.service";
import { RulesUsingFieldComponent } from "#src/app/features/inherited-field/rules-using-field/rules-using-field.component";
import { TranslatableTextInputComponent } from "../../../config/translatable-text-input/translatable-text-input.component";
import { TranslatableText } from "../../../config/multi-lingual-config";
import {
  mergeLocaleTranslations,
  resolveLocaleText,
} from "../../../language/active-locale";
import { generateIdFromLabel } from "../../../../utils/generate-id-from-label/generate-id-from-label";
import { merge } from "rxjs";
import { filter } from "rxjs/operators";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { uniquePropertyValidator } from "app/core/common-components/entity-form/unique-property-validator/unique-property-validator";
import { ConfigureEntityFieldValidatorComponent } from "./configure-entity-field-validator/configure-entity-field-validator.component";
import { FormValidatorConfig } from "app/core/common-components/entity-form/dynamic-form-validators/form-validator-config";
import { AnonymizeOptionsComponent } from "./anonymize-options/anonymize-options.component";
import { MatCheckbox } from "@angular/material/checkbox";
import { AdminDefaultValueComponent } from "../../../default-values/admin-default-value/admin-default-value.component";
import { AdminSearchableCheckboxComponent } from "./admin-searchable-checkbox/admin-searchable-checkbox.component";
import { SimpleDropdownValue } from "app/core/common-components/basic-autocomplete/simple-dropdown-value.interface";
import { asArray } from "app/utils/asArray";
import { ConfigureFieldAdditionalComponent } from "./configure-field-additional/configure-field-additional.component";

/** Columns are stored under their ids as the keys of one object, which sorts a number to the front. */
const idIsNotOnlyDigits: ValidatorFn = (control) =>
  /^\d+$/.test(control.value ?? "") ? { onlyDigitsId: true } : null;

/**
 * Whether a column of this type works in an entry of an embedded table: entries cannot hold
 * entries of their own, and a file is attached to a record, which an entry is not
 * (see the basic-datatypes README).
 */
function supportedInEntries(datatype: DefaultDatatype): boolean {
  return !(
    datatype instanceof SchemaEmbedDatatype || datatype instanceof FileDatatype
  );
}

/** An entry uses some ids for its own API (e.g. `isNew`), where it cannot hold a value. */
const idIsNotReserved =
  (entryType: EntityConstructor): ValidatorFn =>
  (control) =>
    control.value && control.value in entryType.prototype
      ? { reservedId: true }
      : null;

/**
 * Dialog data for AdminEntityFieldComponent
 */
export interface AdminEntityFieldData {
  /** current state of the field being edited */
  entitySchemaField: EntitySchemaField;

  /**
   * Entity type this field is part of,
   * to use as context information.
   * The entityType is not changed by this component.
   *
   * For an inner field of an embedded table this is the stand-in type holding the inner fields
   * (see `createEmbeddedEntityType`), so that they are edited like the fields of a record type.
   */
  entityType: EntityConstructor;

  /**
   * Whether the field is changed only for a single view instead of globally for the entity type.
   * Use to prevent changes to config that are required to be consistent across all uses of the field.
   */
  overwriteLocally: boolean;
}

/**
 * Allows configuration of the schema of a single Entity field, like its dataType and labels.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-admin-entity-field",
  templateUrl: "./admin-entity-field.component.html",
  styleUrls: [
    "./admin-entity-field.component.scss",
    "../../../common-components/entity-form/entity-form/entity-form.component.scss",
  ],
  imports: [
    RulesUsingFieldComponent,
    MatDialogModule,
    MatButtonModule,
    DialogCloseComponent,
    MatInputModule,
    FormsModule,
    MatTabsModule,
    ReactiveFormsModule,
    FontAwesomeModule,
    MatTooltipModule,
    AdminDisplayConditionButtonComponent,
    BasicAutocompleteComponent,
    ConfigureEntityFieldValidatorComponent,
    AnonymizeOptionsComponent,
    MatCheckbox,
    AdminDefaultValueComponent,
    AdminSearchableCheckboxComponent,
    TranslatableTextInputComponent,
    ConfigureFieldAdditionalComponent,
  ],
})
export class AdminEntityFieldComponent implements OnInit {
  data = inject<AdminEntityFieldData>(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<any>>(MatDialogRef);
  private fb = inject(FormBuilder);
  private allDataTypes = inject(DefaultDatatype);
  private entityRegistry = inject(EntityRegistry);
  private readonly destroyRef = inject(DestroyRef);
  private readonly entityConfigService = inject(EntityConfigService);
  private readonly labelValue = signal<TranslatableText | undefined>(undefined);

  /** the label text of the active language, for display outside the form field */
  readonly resolvedLabel = computed(
    () => resolveLocaleText(this.labelValue()) ?? "",
  );

  private readonly validatorConfig = viewChild(
    ConfigureEntityFieldValidatorComponent,
  );

  /** the index of the shown tab: 0 "Basics", then "Advanced Options" and "Validation" (see {@link validationTab}) */
  protected readonly selectedTab = signal(0);

  /**
   * Whether an inner field of an embedded table is edited, rather than a field of a record type.
   * The options that are hidden for it are to be supported as well (see the basic-datatypes README).
   */
  protected readonly editsInnerField = isEmbeddedEntityType(
    this.data.entityType,
  );

  /** "Advanced Options" is not shown for an inner field, which moves this tab up */
  private readonly validationTab = this.editsInnerField ? 1 : 2;

  fieldId: string;
  entityType: EntityConstructor;

  form: FormGroup;
  fieldIdForm: FormControl;

  /** form group of all fields in EntitySchemaField (i.e. without fieldId) */
  schemaFieldsForm: FormGroup;
  readonly additionalForm: FormControl = this.fb.control(this.rawAdditional());
  protected readonly additionalValue = toSignal(
    this.additionalForm.valueChanges,
    { initialValue: this.additionalForm.value },
  );
  dataTypes: SimpleDropdownValue[] = [];

  /** the data type selected in the form, for the validator settings that depend on it */
  readonly selectedDataType = signal<string>(
    this.data.entitySchemaField.dataType,
  );

  /**
   * The record type this field references, if a `selectionCondition` can be applied to the field
   * (and the admin can therefore configure one in the Validation tab): a link to exactly one record type.
   */
  readonly selectionConditionTargetType: Signal<EntityConstructor | undefined> =
    computed(() => {
      if (this.selectedDataType() !== EntityDatatype.dataType) {
        return undefined;
      }
      const types = asArray(this.additionalValue() ?? []);
      // TODO: generalize to support multiple entity types
      if (types.length !== 1 || !this.entityRegistry.has(types[0])) {
        return undefined;
      }
      return this.entityRegistry.get(types[0]);
    });

  /**
   * dataTypes for which a field can hold multiple values (`isArray`),
   * so that the "allow multiple values" option is offered to the user.
   */
  private static readonly MULTI_VALUE_DATATYPES: string[] = [
    ConfigurableEnumDatatype.dataType,
    EntityDatatype.dataType,
  ];

  ngOnInit() {
    this.entityType = this.data.entityType;
    this.initSettings();

    if (this.data.overwriteLocally) {
      this.lockGlobalFields();
    }

    // Auto-generate ID if not yet set
    if (!this.data.entitySchemaField.id) {
      this.autoGenerateId();
    }
    this.initAvailableDatatypes(
      this.allDataTypes as unknown as DefaultDatatype<any, any>[],
    );
  }

  /**
   * Disable editing of those fields that have to be consistent across all uses of the field.
   * @private
   */
  private lockGlobalFields() {
    ["dataType", "additional", "isArray"].forEach((ctrlName) => {
      const control = this.schemaFieldsForm.get(ctrlName);
      if (control?.value) {
        control.disable();
      }
    });
  }

  private initSettings() {
    this.fieldIdForm = this.fb.control(this.data.entitySchemaField.id, {
      validators: [
        Validators.required,
        Validators.pattern(/^[a-zA-Z0-9][a-zA-Z0-9_]*$/),
        ...(this.editsInnerField
          ? [idIsNotOnlyDigits, idIsNotReserved(this.data.entityType)]
          : []),
      ],
      asyncValidators: [
        uniquePropertyValidator({
          getExistingValues: async () =>
            Array.from(this.data.entityType.schema.keys()),
          normalize: true,
          fieldLabel: $localize`:field label:id`,
        }),
      ],
    });
    const labelFormControl = this.fb.control(
      // the raw value (plain string or per-language map) - the input component
      // displays only the active language of it
      this.rawSchemaValue("label"),
      {
        validators: [Validators.required],
        asyncValidators: [
          uniquePropertyValidator({
            getExistingValues: async () => {
              const labels: TranslatableText[] = [];
              for (const [
                key,
                field,
              ] of this.data.entityType.schema.entries()) {
                if (key === this.data.entitySchemaField.id) continue;
                if (field.label) {
                  labels.push(field.label);
                }
              }
              return labels;
            },
            normalize: true,
            fieldLabel: $localize`:field label:label`,
          }),
        ],
      },
    );

    this.schemaFieldsForm = this.fb.group({
      id: this.fieldIdForm,
      label: labelFormControl,
      labelShort: [this.rawSchemaValue("labelShort")],
      displayFullLengthLabel: [
        this.data.entitySchemaField.displayFullLengthLabel ?? false,
      ],
      displayFullLengthOptionLabel: [
        this.data.entitySchemaField.displayFullLengthOptionLabel ?? false,
      ],
      description: [this.rawSchemaValue("description")],

      dataType: [this.data.entitySchemaField.dataType, Validators.required],
      isArray: [this.data.entitySchemaField.isArray],
      additional: this.additionalForm,

      defaultValue: new FormControl(this.data.entitySchemaField.defaultValue),
      searchable: [this.data.entitySchemaField.searchable],
      anonymize: [this.data.entitySchemaField.anonymize],
      viewComponent: [this.data.entitySchemaField.viewComponent],
      editComponent: [this.data.entitySchemaField.editComponent],
      showInDetailsView: [this.data.entitySchemaField.showInDetailsView],
      generateIndex: [this.data.entitySchemaField.generateIndex],
      validators: [this.data.entitySchemaField.validators],
      displayCondition: [this.data.entitySchemaField.displayCondition],
    });
    this.form = this.fb.group({
      id: this.fieldIdForm,
      schemaFields: this.schemaFieldsForm,
    });

    const labelControl = this.schemaFieldsForm.get("label");
    this.labelValue.set(labelControl.value);
    labelControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.labelValue.set(value));

    this.schemaFieldsForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((formValues) => this.updateSchemaFieldFromForm(formValues));

    this.schemaFieldsForm
      .get("labelShort")
      .valueChanges.pipe(
        filter((v) => v === ""),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((v) => {
        // labelShort should never be empty string, in that case it has to be removed so that label works as fallback
        this.schemaFieldsForm.get("labelShort").setValue(null);
      });
    // `additional` is kept as it is when opening, so that saving does not wipe it:
    // it is only reset when the type changes, and then filled by that type's own settings component.
    this.schemaFieldsForm
      .get("dataType")
      .valueChanges.pipe(
        // re-selecting the same type must not reset the settings it already has
        filter((v) => v !== this.selectedDataType()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((v) => {
        // `additional` is reset and validated where it is edited (ConfigureFieldAdditionalComponent)
        this.resetIsArrayIfUnsupported(v);
        this.selectedDataType.set(v);
      });
    this.updateForNewOrExistingField();
  }

  private updateSchemaFieldFromForm(formValues) {
    if (
      JSON.stringify(formValues) === JSON.stringify(this.data.entitySchemaField)
    )
      return;

    for (const key of Object.keys(formValues)) {
      if (formValues[key] !== null) {
        this.data.entitySchemaField[key] = formValues[key];
      } else if (this.data.entitySchemaField.hasOwnProperty(key)) {
        // When field is cleared, delete the property
        delete this.data.entitySchemaField[key];
      }
    }
  }

  private updateForNewOrExistingField() {
    if (!!this.data.entitySchemaField.id) {
      // existing fields' id is readonly
      this.fieldIdForm.disable();
    } else {
      const autoGenerateSubscr = merge(
        this.schemaFieldsForm.get("label").valueChanges,
        this.schemaFieldsForm.get("labelShort").valueChanges,
      )
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.autoGenerateId());
      // stop updating id when user manually edits
      this.fieldIdForm.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => autoGenerateSubscr.unsubscribe());
    }
  }

  entityFieldValidatorChanges(validatorData: FormValidatorConfig) {
    this.schemaFieldsForm.get("validators").setValue(validatorData);
  }

  onEntitySchemaFieldChanges(changes: Partial<EntitySchemaField>) {
    Object.assign(this.data.entitySchemaField, changes);
  }

  private autoGenerateId() {
    // prefer labelShort if it exists, as this makes less verbose IDs
    const label = resolveLocaleText(
      this.schemaFieldsForm.get("labelShort").value ??
        this.schemaFieldsForm.get("label").value,
    );
    const generatedId = generateIdFromLabel(label);
    this.fieldIdForm.setValue(generatedId, { emitEvent: false });
  }

  private initAvailableDatatypes(dataTypes: DefaultDatatype[]) {
    this.dataTypes = dataTypes
      .filter((d) => d.label !== DefaultDatatype.label) // hide "internal" technical dataTypes that did not define a human-readable label
      .filter((d) => !this.editsInnerField || supportedInEntries(d))
      .map((d) => ({
        label: d.label,
        value: d.dataType,
      }));
  }

  objectToLabel = (v: SimpleDropdownValue) => v?.label;
  objectToValue = (v: SimpleDropdownValue) => v?.value;

  /**
   * Whether the user can choose to hold multiple values in one field of the given dataType,
   * i.e. whether the "allow multiple values" option is offered.
   */
  supportsMultiValue(dataType: string): boolean {
    return AdminEntityFieldComponent.MULTI_VALUE_DATATYPES.includes(dataType);
  }

  /**
   * Whether the dataType itself requires multiple values, independent of the user's choice
   * (see {@link DefaultDatatype.normalizeSchemaField}, e.g. "attendance").
   */
  private enforcesMultiValue(dataType: string): boolean {
    const datatype = (
      this.allDataTypes as unknown as DefaultDatatype<any, any>[]
    ).find((d) => d.dataType === dataType);
    return !!datatype?.normalizeSchemaField({ dataType })?.isArray;
  }

  /**
   * Remove the `isArray` flag if the newly selected dataType does not use multiple values.
   *
   * The "allow multiple values" checkbox is only displayed for some dataTypes.
   * Without this reset a previously set `isArray: true` silently remains in the config
   * (e.g. when a multi-select "configurable-enum" field is changed to "long-text"),
   * making the field's value an array that the dataType's display component cannot handle.
   */
  private resetIsArrayIfUnsupported(dataType: string) {
    if (this.supportsMultiValue(dataType) || this.enforcesMultiValue(dataType))
      return;

    const isArrayControl = this.schemaFieldsForm.get("isArray");
    if (!isArrayControl?.value) return;

    // `null` (rather than `false`) so that the flag is removed from the schema entirely
    isArrayControl.setValue(null);
  }

  async save() {
    this.form.markAllAsTouched();
    // Recalculates the value and validation status of the control, also updates the value and validity of its ancestors.
    this.schemaFieldsForm.updateValueAndValidity();

    // the validator settings sub-form is not part of `form`, so its validity is checked separately
    const validatorForm = this.validatorConfig()?.validatorForm();
    validatorForm?.markAllAsTouched();

    const settingsInvalid = validatorForm?.invalid;
    if (this.form.invalid) {
      // all checked controls of `form` (id, label, type) are on the "Basics" tab
      this.selectedTab.set(0);
    } else if (settingsInvalid) {
      // show the errors of the settings, which are not visible on the other tabs
      this.selectedTab.set(this.validationTab);
    }
    if (this.form.invalid || settingsInvalid) return;
    this.data.entitySchemaField.id = this.fieldIdForm.getRawValue();
    this.dialogRef.close(this.data.entitySchemaField);
  }

  resetToBaseFieldSettings() {
    this.dialogRef.close(this.fieldIdForm.getRawValue());
  }

  /** The field's `additional`, with the texts of all languages restored from the config document. */
  private rawAdditional(): unknown {
    const edited = this.data.entitySchemaField.additional;
    if (this.editsInnerField) {
      // an inner field is not in the config document; its own values are raw already
      return edited;
    }
    return this.entityConfigService.getRawFieldAdditional(
      this.data.entityType,
      this.data.entitySchemaField.id,
      edited,
    );
  }

  /**
   * The raw, unresolved value of a schema field property, taken from the config
   * document so that all configured languages are available for editing.
   * The runtime schema only holds the text of the currently active language.
   */
  private rawSchemaValue(property: string): TranslatableText | undefined {
    const value = this.data.entitySchemaField[property];

    if (this.editsInnerField) {
      // an inner field has no entry of its own in the config document: it is stored raw
      // in the `additional` of the embedded field holding it
      return value;
    }

    if (
      this.data.overwriteLocally &&
      value !==
        this.entityType.schema.get(this.data.entitySchemaField.id)?.[property]
    ) {
      // a text of this view's own field config, which is stored raw already.
      // Otherwise it is the global schema's text, resolved to the active language:
      // take it from the config document below, or saving this view would keep
      // only the admin's language of it
      return value;
    }

    const entityConfig = this.entityConfigService.getRawEntityConfig(
      this.entityType,
    );
    const rawValue =
      entityConfig?.attributes?.[this.data.entitySchemaField.id]?.[property];

    // The config document only has what was saved, the runtime schema also has the
    // edits applied on this page since. Combine them the way saving does: that keeps
    // the translations of other languages, but not an outdated text. A field that is
    // not in the config yet (newly added) has no raw value, so the schema's wins.
    return mergeLocaleTranslations(
      { [property]: rawValue },
      { [property]: this.data.entitySchemaField[property] },
    )[property];
  }
}
