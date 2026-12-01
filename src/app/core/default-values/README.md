# Core Module: Default Values

A Record's fields can have a "default value" configured, which is set while creating a new record (see `EntitySchemaField`).
This also applies to fields that are not part of the form the record is created in (e.g. the columns of a related-entities table),
so that a hidden field still gets its default value or inherited value.
For advanced modes this value can also be updated later on, when the underlying rule is triggered.

See `DefaultValueConfig` for the structure used in the record schema.

---

This core module provides a framework with entrypoints to implement different default value modes.
Each defaultValue mode needs to implement:

1. A config interface that defines the required configuration or rules for service to calculate a default value (the type for `DefaultValueConfig.config`).
2. A service that `extends DefaultValueStrategy` and implements functionality to calculate a default value:
   - `getDefaultValue(record, field)` calculates the value from the new record.
     The `DefaultValueService` sets it to the empty fields of a new record before a form is created for it (see `EntityFormService.createEntityForm`),
     so the form shows it as the field's initial value.
   - optionally `watchDefaultValue(formControl, field, form)` keeps the value up to date while the new record is edited,
     if it depends on what the user enters in other fields (e.g. inherited values follow the linked parent record).
3. A component that `extends CustomFormControlDirective<DefaultValueConfigX>` (where DefaultValueConfigX is your config (1)) and implements form control for the Admin UI that allows users to configure the default value configuration.
   - make sure that this only emits new values when there is a fully valid config, otherwise it should emit `null`.

Provide your service as a multi-provider to register it with this module and make
the Admin UI as well as the service available:

```
{ provide: DefaultValueStrategy, useClass: MyDefaultValueService, multi: true }
```

You currently also need to add your AdminComponent to the `AdminDefaultValueComponent` template manually.
