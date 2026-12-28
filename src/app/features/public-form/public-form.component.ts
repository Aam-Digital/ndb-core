import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  ChangeDetectionStrategy,
  signal,
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { EntityRegistry } from "../../core/entity/database-entity.decorator";
import { EntityMapperService } from "../../core/entity/entity-mapper/entity-mapper.service";
import {
  PublicFormConfig,
  PublicFormEntityFormConfig,
} from "./public-form-config";
import { Entity, EntityConstructor } from "../../core/entity/model/entity";
import {
  EntityFormService,
  hasOnlyWarnings,
} from "../../core/common-components/entity-form/entity-form.service";
import { EntityFormComponent } from "../../core/common-components/entity-form/entity-form/entity-form.component";
import { MatButtonModule } from "@angular/material/button";
import { ConfigService } from "../../core/config/config.service";
import { ConfigurableEnumDatatype } from "../../core/basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype";
import { normalizeEnumAdditional } from "../../core/basic-datatypes/configurable-enum/configurable-enum.types";
import { MatCardModule } from "@angular/material/card";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { FieldGroup } from "../../core/entity-details/form/field-group";
import { InvalidFormFieldError } from "../../core/common-components/entity-form/invalid-form-field.error";
import {
  FormFieldConfig,
  toFormFieldConfig,
} from "app/core/common-components/entity-form/FormConfig";
import { DefaultValueConfig } from "../../core/default-values/default-value-config";
import { DisplayImgComponent } from "../file/display-img/display-img.component";
import { EntityAbility } from "app/core/permissions/ability/entity-ability";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { MarkdownPageModule } from "../markdown-page/markdown-page.module";
import { DatabaseResolverService } from "../../core/database/database-resolver.service";
import {
  PublicFormEntry,
  PublicFormLinkingService,
} from "./public-form-linking.service";
import { UpdateMetadata } from "../../core/entity/model/update-metadata";
import { resolveLocaleText } from "../../core/language/active-locale";
import { SiteSettingsService } from "../../core/site-settings/site-settings.service";
import { LanguageSelectComponent } from "../../core/language/language-select/language-select.component";

@UntilDestroy()
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-public-form",
  templateUrl: "./public-form.component.html",
  styleUrls: ["./public-form.component.scss"],
  imports: [
    EntityFormComponent,
    MatButtonModule,
    MatCardModule,
    DisplayImgComponent,
    FontAwesomeModule,
    MarkdownPageModule,
    LanguageSelectComponent,
  ],
})
export class PublicFormComponent<E extends Entity> implements OnInit {
  private databaseResolver = inject(DatabaseResolverService);
  private route = inject(ActivatedRoute);
  private entities = inject(EntityRegistry);
  private entityMapper = inject(EntityMapperService);
  private entityFormService = inject(EntityFormService);
  private configService = inject(ConfigService);
  private readonly publicFormLinkingService = inject(PublicFormLinkingService);
  private readonly siteSettings = inject(SiteSettingsService);

  private ability = inject(EntityAbility);
  private router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  formConfig = signal<PublicFormConfig | undefined>(undefined);

  /** display only - `formConfig` stays raw so every language is kept */
  readonly formTitle = computed(() =>
    resolveLocaleText(this.formConfig()?.title),
  );
  readonly formDescription = computed(() =>
    resolveLocaleText(this.formConfig()?.description),
  );

  /**
   * Visitors have no account: the choice is stored in localStorage and applied
   * on reload by `initLanguage()`, which needs no logged-in user.
   */
  readonly availableLocales = this.siteSettings.enabledLocales;

  /**
   * Hidden if the system does not allow language switching, and if it is set up
   * for one language only, which leaves nothing to choose between.
   */
  readonly showLanguageSelect = computed(
    () =>
      this.siteSettings.languageSwitchingEnabled &&
      this.availableLocales().length > 1,
  );

  entityFormEntries = signal<
    Array<
      PublicFormEntry & {
        config: PublicFormEntityFormConfig;
        entityType: EntityConstructor<Entity>;
        fieldGroups: FieldGroup[];
      }
    >
  >([]);
  error = signal<"not_found" | "no_permissions" | undefined>(undefined);
  validationError = signal(false);
  invalidFieldNames = signal<string[]>([]);

  /** A save is running; blocks a second submit of the same new record. */
  readonly isSubmitting = signal(false);

  ngOnInit() {
    this.databaseResolver.initDatabasesForAnonymous();

    // wait for config to be initialized
    this.configService.configUpdates
      .pipe(untilDestroyed(this))
      .subscribe(() => this.loadFormConfig());
  }

  async submit() {
    if (this.isSubmitting()) {
      return;
    }
    this.isSubmitting.set(true);
    try {
      await this.saveEntries();
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private async saveEntries() {
    this.clearValidationState();
    const formMetadataBy = `PublicForm:${this.formConfig().getId(true)}`;
    this.publicFormLinkingService.applyLinkedFromForm(this.entityFormEntries());
    if (this.hasInvalidForms()) {
      this.markAllFormsAsTouched();
      // Collect invalid field names for summary message
      this.validationError.set(true);
      this.invalidFieldNames.set(this.collectInvalidFieldNames());
      return;
    }
    try {
      for (const entry of this.entityFormEntries()) {
        // Skip entries that were already saved in a previous submit attempt.
        // After a successful save the entity has a `_rev` (isNew === false).
        // Re-saving it would be treated as an "update" — which the "public"
        // role is not permitted to do (it only has "create") — and would also
        // risk creating a duplicate. This makes a retry after a partially
        // successful submission resume cleanly instead of failing.
        if (entry.entity && !entry.entity.isNew) {
          continue;
        }
        entry.entity.created = new UpdateMetadata(formMetadataBy);
        await this.entityFormService.saveChanges(entry.form, entry.entity);
      }
      this.router.navigate(["/public-form/submission-success"], {
        queryParams: {
          showSubmitAnotherButton:
            this.formConfig()?.showSubmitAnotherButton !== false,
        },
      });
    } catch (e) {
      if (e instanceof InvalidFormFieldError) {
        this.markAllFormsAsTouched();
        // Collect invalid field names for summary message
        this.validationError.set(true);
        this.invalidFieldNames.set(this.collectInvalidFieldNames());
        return;
      }
      throw e;
    }
  }

  async reset() {
    if (this.isSubmitting()) {
      return;
    }
    this.clearValidationState();
    await this.initForms();
  }

  private clearValidationState() {
    this.validationError.set(false);
    this.invalidFieldNames.set([]);
  }

  private hasInvalidForms(): boolean {
    return this.entityFormEntries().some((entry) => {
      const formGroup = entry.form?.formGroup;
      return formGroup
        ? formGroup.invalid && !hasOnlyWarnings(formGroup)
        : true;
    });
  }

  private markAllFormsAsTouched() {
    this.entityFormEntries().forEach((entry) => {
      entry.form?.formGroup?.markAllAsTouched();
    });
  }

  /**
   * Collects the labels of all invalid fields across all form entries.
   * This provides a summary for forms with many fields where the invalid field might be off-screen.
   */
  private collectInvalidFieldNames(): string[] {
    const invalidNames: string[] = [];

    for (const entry of this.entityFormEntries()) {
      if (entry.form?.formGroup?.invalid) {
        const formGroup = entry.form.formGroup;
        const fieldConfigs = entry.form.fieldConfigs;

        for (const control of Object.keys(formGroup.controls)) {
          const formControl = formGroup.get(control);
          if (formControl?.invalid) {
            // Find the field config to get the label
            const fieldConfig = fieldConfigs.find((f) => f.id === control);
            invalidNames.push(fieldConfig?.label || control);
          }
        }
      }
    }

    return [...new Set(invalidNames)];
  }

  private async loadFormConfig() {
    const id = this.route.snapshot.paramMap.get("id");

    const publicForms = (await this.entityMapper.loadType(PublicFormConfig))
      .map((formConfig) => this.configService.applyMigrations(formConfig))
      .map((formConfig) => migratePublicFormConfig(formConfig));

    const formConfig = publicForms.find(
      (form: PublicFormConfig) => form.route === id || form.getId(true) === id,
    );
    if (!formConfig) {
      this.error.set("not_found");
      return;
    }
    this.formConfig.set(formConfig);

    const entries = this.getEntityFormEntriesConfig().map((config) => {
      const entityType = this.entities.get(
        config.entity,
      ) as EntityConstructor<Entity>;
      return {
        config,
        entityType,
        entity: null,
        fieldGroups: config.columns,
        form: null,
      };
    });

    if (
      entries.some((entry) => this.ability.cannot("create", entry.entityType))
    ) {
      this.error.set("no_permissions");
      return;
    }

    entries.forEach((entry) => {
      this.handlePrefilledFields(entry.config, entry.fieldGroups);
    });
    this.publicFormLinkingService.handleUrlParameterLinking(
      entries,
      this.route.snapshot?.queryParams || {},
      this.applyPrefill.bind(this),
    );

    await this.initForms(entries);
  }

  private handlePrefilledFields(
    formConfig: PublicFormEntityFormConfig,
    fieldGroups: FieldGroup[],
  ) {
    if (formConfig.prefilled && typeof formConfig.prefilled === "object") {
      for (const [fieldId, defaultValue] of Object.entries(
        formConfig.prefilled,
      )) {
        this.applyPrefill(
          fieldGroups,
          fieldId,
          defaultValue as DefaultValueConfig,
        );
      }
    }
  }

  /**
   * - If field already exists in existing column then only set defaultValue.
   * - If field not found in any existing column then  add to last column hidden by default.
   */
  private applyPrefill(
    fieldGroups: FieldGroup[],
    fieldId: string,
    defaultValue: DefaultValueConfig,
    hideFromForm?: boolean,
  ) {
    if (!fieldId) return;
    const findField = (field) =>
      field === fieldId || (typeof field === "object" && field.id === fieldId);
    const fieldGroup = fieldGroups.find((group) =>
      group.fields.some(findField),
    );

    if (fieldGroup) {
      const fieldIndex = fieldGroup.fields.findIndex(findField);
      const existingField: FormFieldConfig = toFormFieldConfig(
        fieldGroup.fields[fieldIndex],
      );
      existingField.defaultValue = defaultValue;
      fieldGroup.fields[fieldIndex] = existingField;
    } else {
      const lastColumn = fieldGroups.at(-1);
      lastColumn?.fields.push({
        id: fieldId,
        defaultValue,
        hideFromForm: hideFromForm ?? true,
      });
    }
  }

  private async initForms(entries = this.entityFormEntries()) {
    for (const entry of entries) {
      entry.entity = new entry.entityType();
      entry.form = await this.entityFormService.createEntityForm(
        [].concat(...entry.fieldGroups.map((group) => group.fields)),
        entry.entity,
        this.destroyRef,
      );

      entry.form.formGroup.valueChanges
        .pipe(untilDestroyed(this))
        .subscribe(() => {
          if (!this.validationError()) {
            return;
          }

          if (this.hasInvalidForms()) {
            this.invalidFieldNames.set(this.collectInvalidFieldNames());
            return;
          }

          this.clearValidationState();
        });
    }
    this.entityFormEntries.set([...entries]);
  }

  private getEntityFormEntriesConfig(): PublicFormEntityFormConfig[] {
    const config = this.formConfig()!;
    if (Array.isArray(config.forms) && config.forms.length) {
      return config.forms.map((form) =>
        this.applyDefaultPublicFormFieldDisplaySettings(form),
      );
    }

    return [
      this.applyDefaultPublicFormFieldDisplaySettings({
        entity: config.entity,
        columns: config.columns,
        prefilled: config.prefilled,
        linkedEntities: config.linkedEntities,
      }),
    ];
  }

  /**
   * A public form has the room to show the full labels of its dropdown options,
   * so it does that by default, whatever the fields themselves configure
   * (see {@link ConfigurableEnumAdditional}).
   */
  private applyDefaultPublicFormFieldDisplaySettings(
    formConfig: PublicFormEntityFormConfig,
  ): PublicFormEntityFormConfig {
    const schema = this.schemaOf(formConfig.entity);

    formConfig.columns = (formConfig.columns ?? []).map((group) => {
      group.fields = group.fields.map((field) => {
        const fieldConfig = toFormFieldConfig(field);
        const withDefaults: FormFieldConfig = {
          ...fieldConfig,
          displayFullLengthLabel: fieldConfig.displayFullLengthLabel ?? true,
        };

        const schemaField = schema?.get(fieldConfig.id);
        // the form can render a field as a dropdown that the schema does not define as one
        const dataType = fieldConfig.dataType ?? schemaField?.dataType;
        if (dataType === ConfigurableEnumDatatype.dataType) {
          // the whole config of the field, so that its options set survives the override
          const configured = normalizeEnumAdditional(
            fieldConfig.additional ?? schemaField?.additional,
          );
          withDefaults.additional = {
            ...configured,
            // the form shows them in full whatever the field itself configures,
            // unless this form says otherwise for the field
            displayFullLengthOptionLabel:
              normalizeEnumAdditional(fieldConfig.additional)
                ?.displayFullLengthOptionLabel ??
              legacyFullLengthOptionLabel(fieldConfig) ??
              true,
          };
        }

        return withDefaults;
      });
      return group;
    });

    return formConfig;
  }

  /** the schema of a record type, if it is one that exists */
  private schemaOf(entityType: string) {
    return this.entities.has(entityType)
      ? this.entities.get(entityType).schema
      : undefined;
  }
}

/**
 * Forms configured before the setting moved into the field's `additional` hold it
 * as a property of the column itself (see {@link ConfigurableEnumAdditional}).
 * Can be removed once no form config uses that format anymore.
 */
function legacyFullLengthOptionLabel(
  fieldConfig: FormFieldConfig,
): boolean | undefined {
  return (fieldConfig as { displayFullLengthOptionLabel?: boolean })
    .displayFullLengthOptionLabel;
}

export function migratePublicFormConfig(
  formConfig: PublicFormConfig,
): PublicFormConfig {
  const migrateColumns = (columns?: Array<FieldGroup | string[]>) => {
    if (!columns) return columns as FieldGroup[];
    return columns.map((column) => {
      return Array.isArray(column)
        ? { fields: column, header: null }
        : { fields: column.fields || [], header: column?.header || null };
    });
  };

  const migrateLinkedEntities = (linkedEntities: any): string[] | undefined => {
    if (!linkedEntities) return undefined;
    if (Array.isArray(linkedEntities) && linkedEntities.length === 0) {
      return undefined;
    }
    if (
      Array.isArray(linkedEntities) &&
      linkedEntities.every((item) => typeof item === "string")
    ) {
      return linkedEntities;
    }
    // migrate old format (FormFieldConfig[]) to new format (string[])
    if (
      Array.isArray(linkedEntities) &&
      linkedEntities.some((item) => typeof item === "object" && item?.id)
    ) {
      return linkedEntities.map((item) => item.id).filter((id) => id);
    }
    return undefined;
  };

  formConfig.columns = migrateColumns(formConfig.columns) as FieldGroup[];
  formConfig.linkedEntities = migrateLinkedEntities(formConfig.linkedEntities);

  if (Array.isArray(formConfig.forms)) {
    formConfig.forms = formConfig.forms.map((form) => ({
      ...form,
      columns: migrateColumns(form.columns) as FieldGroup[],
      linkedEntities: migrateLinkedEntities(form.linkedEntities),
    }));
  }
  return formConfig;
}
