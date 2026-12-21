import { ComponentTuple } from "../dynamic-components";

export const coreComponents: ComponentTuple[] = [
  [
    "DisplayConfigurableEnum",
    () =>
      import("./basic-datatypes/configurable-enum/display-configurable-enum/display-configurable-enum.component").then(
        (c) => c.DisplayConfigurableEnumComponent,
      ),
  ],
  [
    "EditConfigurableEnum",
    () =>
      import("./basic-datatypes/configurable-enum/edit-configurable-enum/edit-configurable-enum.component").then(
        (c) => c.EditConfigurableEnumComponent,
      ),
  ],
  [
    "ConfigurableEnumAdditionalConfig",
    () =>
      import("./basic-datatypes/configurable-enum/configurable-enum-additional-config/configurable-enum-additional-config.component").then(
        (c) => c.ConfigurableEnumAdditionalConfigComponent,
      ),
  ],
  [
    "Form",
    () =>
      import("./entity-details/form/form.component").then(
        (c) => c.FormComponent,
      ),
  ],
  [
    "EditEntity",
    () =>
      import("./basic-datatypes/entity/edit-entity/edit-entity.component").then(
        (c) => c.EditEntityComponent,
      ),
  ],
  [
    "EntityAdditionalConfig",
    () =>
      import("./basic-datatypes/entity/entity-additional-config/entity-additional-config.component").then(
        (c) => c.EntityAdditionalConfigComponent,
      ),
  ],
  [
    "DisplayEntity",
    () =>
      import("./basic-datatypes/entity/display-entity/display-entity.component").then(
        (c) => c.DisplayEntityComponent,
      ),
  ],
  [
    "EntityBlock",
    () =>
      import("./basic-datatypes/entity/entity-block/entity-block.component").then(
        (c) => c.EntityBlockComponent,
      ),
  ],
  [
    "EditTextWithAutocomplete",
    () =>
      import("./common-components/edit-text-with-autocomplete/edit-text-with-autocomplete.component").then(
        (c) => c.EditTextWithAutocompleteComponent,
      ),
  ],
  [
    "EditAge",
    () =>
      import("./basic-datatypes/date-with-age/edit-age/edit-age.component").then(
        (c) => c.EditAgeComponent,
      ),
  ],
  [
    "EditText",
    () =>
      import("./basic-datatypes/string/edit-text/edit-text.component").then(
        (c) => c.EditTextComponent,
      ),
  ],
  [
    "EditTranslatableText",
    () =>
      import("./config/translatable-text-input/translatable-text-input.component").then(
        (c) => c.TranslatableTextInputComponent,
      ),
  ],
  [
    "EditBoolean",
    () =>
      import("./basic-datatypes/boolean/edit-boolean/edit-boolean.component").then(
        (c) => c.EditBooleanComponent,
      ),
  ],
  [
    "EditDate",
    () =>
      import("./basic-datatypes/date/edit-date/edit-date.component").then(
        (c) => c.EditDateComponent,
      ),
  ],
  [
    "EditDateRange",
    () =>
      import("./basic-datatypes/date-range/edit-date-range/edit-date-range.component").then(
        (c) => c.EditDateRangeComponent,
      ),
  ],
  [
    "DateRangeAdditionalConfig",
    () =>
      import("./basic-datatypes/date-range/date-range-additional-config/date-range-additional-config.component").then(
        (c) => c.DateRangeAdditionalConfigComponent,
      ),
  ],
  [
    "EditMonth",
    () =>
      import("./basic-datatypes/month/edit-month/edit-month.component").then(
        (c) => c.EditMonthComponent,
      ),
  ],
  [
    "EditLongText",
    () =>
      import("./basic-datatypes/string/edit-long-text/edit-long-text.component").then(
        (c) => c.EditLongTextComponent,
      ),
  ],
  [
    "EditPhoto",
    () =>
      import("../features/file/edit-photo/edit-photo.component").then(
        (c) => c.EditPhotoComponent,
      ),
  ],
  [
    "EditNumber",
    () =>
      import("./basic-datatypes/number/edit-number/edit-number.component").then(
        (c) => c.EditNumberComponent,
      ),
  ],
  [
    "DisplayDescriptionOnly",
    () =>
      import("./common-components/description-only/display-description-only/display-description-only.component").then(
        (c) => c.DisplayDescriptionOnlyComponent,
      ),
  ],
  [
    "DisplayCheckmark",
    () =>
      import("./basic-datatypes/boolean/display-checkmark/display-checkmark.component").then(
        (c) => c.DisplayCheckmarkComponent,
      ),
  ],
  [
    "DisplayText",
    () =>
      import("./basic-datatypes/string/display-text/display-text.component").then(
        (c) => c.DisplayTextComponent,
      ),
  ],
  [
    "DisplayTranslatableText",
    () =>
      import("./config/display-translatable-text/display-translatable-text.component").then(
        (c) => c.DisplayTranslatableTextComponent,
      ),
  ],
  [
    "DisplayLongText",
    () =>
      import("./basic-datatypes/string/display-long-text/display-long-text.component").then(
        (c) => c.DisplayLongTextComponent,
      ),
  ],

  [
    "DisplayDate",
    () =>
      import("./basic-datatypes/date/display-date/display-date.component").then(
        (c) => c.DisplayDateComponent,
      ),
  ],
  [
    "DisplayEntityType",
    () =>
      import("./entity/display-entity-type/display-entity-type.component").then(
        (c) => c.DisplayEntityTypeComponent,
      ),
  ],
  [
    "DisplayDateRange",
    () =>
      import("./basic-datatypes/date-range/display-date-range/display-date-range.component").then(
        (c) => c.DisplayDateRangeComponent,
      ),
  ],
  [
    "DisplayMonth",
    () =>
      import("./basic-datatypes/month/display-month/display-month.component").then(
        (c) => c.DisplayMonthComponent,
      ),
  ],
  [
    "ReadonlyFunction",
    () =>
      import("./common-components/display-readonly-function/readonly-function.component").then(
        (c) => c.ReadonlyFunctionComponent,
      ),
  ],
  [
    "DisplayPercentage",
    () =>
      import("./basic-datatypes/number/display-percentage/display-percentage.component").then(
        (c) => c.DisplayPercentageComponent,
      ),
  ],
  [
    "DisplayDynamicPercentage",
    () =>
      import("./basic-datatypes/number/display-dynamic-percentage/display-calculated-value.component").then(
        (c) => c.DisplayCalculatedValueComponent,
      ),
  ],
  [
    "DisplayCalculatedValue",
    () =>
      import("./basic-datatypes/number/display-dynamic-percentage/display-calculated-value.component").then(
        (c) => c.DisplayCalculatedValueComponent,
      ),
  ],
  [
    "DisplayUnit",
    () =>
      import("./basic-datatypes/number/display-unit/display-unit.component").then(
        (c) => c.DisplayUnitComponent,
      ),
  ],
  [
    "DisplayAge",
    () =>
      import("./basic-datatypes/date-with-age/display-age/display-age.component").then(
        (c) => c.DisplayAgeComponent,
      ),
  ],
  [
    "UserSecurity",
    () =>
      import("./user/entity-user/entity-user.component").then(
        (c) => c.EntityUserComponent,
      ),
  ],
  [
    "Dashboard",
    () =>
      import("./dashboard/dashboard/dashboard.component").then(
        (c) => c.DashboardComponent,
      ),
  ],
  [
    "EntityList",
    () =>
      import("./entity-list/entity-list/entity-list.component").then(
        (c) => c.EntityListComponent,
      ),
  ],
  [
    "EntityDetails",
    () =>
      import("./entity-details/entity-details/entity-details.component").then(
        (c) => c.EntityDetailsComponent,
      ),
  ],
  [
    "RelatedEntities",
    () =>
      import("./entity-details/related-entities/related-entities.component").then(
        (c) => c.RelatedEntitiesComponent,
      ),
  ],
  [
    "DisplayRelatedEmbeddedField",
    () =>
      import("./entity-details/related-entities/display-related-embedded-field/display-related-embedded-field.component").then(
        (c) => c.DisplayRelatedEmbeddedFieldComponent,
      ),
  ],
  [
    "EmbeddedArrayData",
    () =>
      import("./entity-details/embedded-array-data/embedded-array-data.component").then(
        (c) => c.EmbeddedArrayDataComponent,
      ),
  ],
  [
    "RelatedTimePeriodEntities",
    () =>
      import("./entity-details/related-time-period-entities/related-time-period-entities.component").then(
        (c) => c.RelatedTimePeriodEntitiesComponent,
      ),
  ],
  [
    "RelatedEntitiesWithSummary",
    () =>
      import("./entity-details/related-entities-with-summary/related-entities-with-summary.component").then(
        (c) => c.RelatedEntitiesWithSummaryComponent,
      ),
  ],
  [
    "EditEntityType",
    () =>
      import("./entity/edit-entity-type/edit-entity-type.component").then(
        (c) => c.EditEntityTypeComponent,
      ),
  ],
  [
    "EditCondition",
    () =>
      import("./admin/building-blocks/edit-condition/edit-condition.component").then(
        (c) => c.EditConditionComponent,
      ),
  ],

  [
    "EditUrl",
    () =>
      import("./basic-datatypes/string/edit-url/edit-url.component").then(
        (c) => c.EditUrlComponent,
      ),
  ],
  [
    "DisplayUrl",
    () =>
      import("./basic-datatypes/string/display-url/display-url.component").then(
        (c) => c.DisplayUrlComponent,
      ),
  ],
  [
    "EditEmail",
    () =>
      import("./basic-datatypes/string/edit-email/edit-email.component").then(
        (c) => c.EditEmailComponent,
      ),
  ],
  [
    "DisplayEmail",
    () =>
      import("./basic-datatypes/string/display-email/display-email.component").then(
        (c) => c.DisplayEmailComponent,
      ),
  ],
  [
    "EditAvailableLocales",
    () =>
      import("./language/edit-available-locales/edit-available-locales.component").then(
        (c) => c.EditAvailableLocalesComponent,
      ),
  ],
  [
    "EditDateFormat",
    () =>
      import("./basic-datatypes/date/edit-date-format/edit-date-format.component").then(
        (c) => c.EditDateFormatComponent,
      ),
  ],
  [
    "EditColor",
    () =>
      import("./common-components/color-input/color-input.component").then(
        (c) => c.ColorInputComponent,
      ),
  ],
  [
    "EditJson",
    () =>
      import("./admin/json-editor/edit-json/edit-json.component").then(
        (c) => c.EditJsonComponent,
      ),
  ],
  [
    "FreeTextFilter",
    () =>
      import("./common-components/entities-table/free-text-filter/free-text-filter.component").then(
        (c) => c.FreeTextFilterComponent,
      ),
  ],
  [
    "EditSchemaEmbedArray",
    () =>
      import("./basic-datatypes/schema-embed/edit-schema-embed-array/edit-schema-embed-array.component").then(
        (c) => c.EditSchemaEmbedArrayComponent,
      ),
  ],
  [
    "DisplaySchemaEmbedArray",
    () =>
      import("./basic-datatypes/schema-embed/display-schema-embed-array/display-schema-embed-array.component").then(
        (c) => c.DisplaySchemaEmbedArrayComponent,
      ),
  ],
  [
    "SchemaEmbedArrayAdditionalConfig",
    () =>
      import("./basic-datatypes/schema-embed/schema-embed-array-additional-config/schema-embed-array-additional-config.component").then(
        (c) => c.SchemaEmbedArrayAdditionalConfigComponent,
      ),
  ],
];
