# How to create a new Datatype

"Datatypes" define how a single field (i.e. entity property) is stored and displayed.
They are core building blocks for all entities and can enable advanced functionality, like displaying a streetmap for an address.

The Aam Digital core defines most commonly known datatypes already (see `CoreModule`).
The architecture of datatypes is designed for extension however, so you can easily add further types.

A datatype consists of three parts that can be provided as custom implementations:

1. A `DefaultDatatype` implementation, defining a "name" for the type, how the values are stored in the DB and which components are used for it in the UI
2. An `EditComponent` implementation, defining a component that provides special UI for the FormField through which this type of values can be edited and viewed in Detail Views.
3. A `DisplayComponent` implementation, defining a component for showing the value in a read-only way (e.g. in table columns)

You can reuse the components of existing datatypes, if your type does not require customization for one of these aspects. However, you should implement a class extending the DefaultDatatype in order to register in the admin and configuration system.

## The base: Extending `DefaultDatatype`

`DefaultDatatype` is the base class for all implementations of custom datatypes.
It implements default logic for all the required aspects so that you can override only those parts that are relevant for your new type.

Implementations of new datatypes extend the `DefaultDatatype` and override the static attributes, that configure the name and UI for the new type, as well as (optionally) override the default method for transforming values for storage in the database and imports.

Datatype implementations are Angular Services.
You can use Angular's dependency injection to access any other services, if needed for more complex logic.

## Defining a new Datatype

1. Create a new class (according to our file name convention it should follow the pattern `my-custom.datatype.ts`)
2. Use inheritance to extend the `DefaultDatatype` class
3. Define your datatype identifier (which is used in `@DatabaseField` annotations in their `EntitySchemaField.dataType` definitions to use this type) by setting the `static override dataType = "my-custom"` property of your class
4. Define other important properties:
   - `label`: To allow admin users to select this type in the form builder under this human-readable name
   - `viewComponent`: The string ID for the DisplayComponent (see below) used for read-only presentation of the value in tables
   - `editComponent`: The string ID for the EditComponent (see below) used for form field UI of the value in detail views
   - `internalValidators`: Rules that every value of the type has to pass, added to every entity form field of this type (independent of the edit component and in addition to the `validators` configured for the field, see [Form Validators](../common-components/entity-form/dynamic-form-validators/README.md))
   - `storedFormat`: How the database format of a value relates to the entity's value (as is, a text for an object like a `Date`, or the id of a dropdown option), which conditions on the field depend on (see the [filter module](../filter/README.md))
   - `offersOptions`: Whether a value is one of a list of options (like a dropdown option or a linked record), so that the conditions editor lets the user select several values for a condition on the field
   - `toStoredDayBound()` and `toStoredDay()`: If the database does not store a day as `"YYYY-MM-DD"` (e.g. a timestamp), override them to convert a day into the stored format. Filters compare with the result (`$gte`, `$lte`, ...), and "Add new" pre-fills a field with it. Without them, a day string is compared with the stored value.
5. Override any of the other aspects and methods if you want to customize, like the data transformation methods (see below)
6. **Register the datatype** as a "multi" provider so the platform picks it up (see [Registering the new Datatype](#registering-the-new-datatype) below).

This could result in a Datatype class like this:

```
@Injectable()
export class MyCustomDatatype extends DefaultDatatype<SpecialObject, string> {
  static override dataType = "my-custom";
  static override label: string = $localize`:datatype-label:My Custom Type`;

  override editComponent = "EditMyCustom";
  override viewComponent = "DisplayText";
  // make sure to register your new components in the ComponentRegistry (see below)

  constructor() {
    super();
    // use constructor to simply inject other services you need
    // alternatively you can also use Angular's `inject()` function
  }

  transformToDatabaseFormat(value: SpecialObject): string {
    // storing as string in the database for whatever reason
    return value.toString();
  }

  transformToObjectFormat(value: string): SpecialObject {
    return transformToSpecialObject(value);
  }

  importConfigComponent = "SpecialImportValueMapping";

  importMapFunction(value: any, schemaField: EntitySchemaField, additional?: any) {
    return SpecialValueParserForDifferentImportFormats(value);
  }
}
```

Please also refer to the extensive JsDoc code comments in the `DefaultDatatype` class.

## Admin settings of a datatype (`additional`)

Everything that only a specific datatype understands belongs in the field's
`additional` config, not in a property of its own on `EntitySchemaField`.
The admin field editor treats `additional` as one opaque value
and lets the datatype provide the component that edits it,
so its shape stays known only to the datatype and its own module:

```ts
override additionalConfigComponent = "MyCustomAdditionalConfig";
override additionalConfigDescription = $localize`Explains the options.`;
```

The component implements `AdditionalConfigComponent`
and declares the inputs of `AdditionalConfigInputs` that it needs
(see [additional-config.ts](../admin/admin-entity-details/admin-entity-field/configure-field-additional/additional-config.ts)).
It edits the whole `additional` value through its `formControl`
(an unset config is `null`).
Register it in the component registry like other dynamic components
(`@DynamicComponent("MyCustomAdditionalConfig")`
and `components.addAll` in your module).

Reuse `JsonAdditionalConfig` for options that have no specific UI yet:
it edits `additional` as raw JSON,
with `additionalConfigDescription` shown as the tooltip.
`long-text`, `file`, `photo` and `time-interval` use it.
Always set that description when reusing it, with an example of the options:
it is the only explanation admins get of what they can write there.

A datatype that names no component offers no settings for `additional`
in the editor.

If a field of your datatype is unusable without its `additional`
(a dropdown without a set of options, a link without a record type),
also set `additionalConfigRequired`:

```ts
override additionalConfigRequired = true;
```

The field editor then requires the setting, and blocks saving the field
until your settings component has loaded - it is fetched lazily, so a field
could otherwise be saved in the moment before the setting can be made at all.

## Datatypes for combined values

A datatype can store several values together in one field. The `date-range` type is an example: it holds a
start and an end date as one object (`{ start: "2026-03-01", end: "2026-05-31" }` in the database), either of which
can be missing. Its datatype class reuses the `date-only` conversion for both dates, and it contributes its own edit
component (a range picker), display component, sorting (by start date), export (one column per date),
anonymization and a validator (the end must not be before the start). See [`date-range`](date-range/date-range.datatype.ts).

Next to the calendar, its edit component offers predefined periods (the current and the last month, quarter and year).
The `additional` config of the field can change them: a list in the format of the options of date filters
(`DateRangeFilterConfigOption`) replaces them, and an empty list offers none. In the Admin UI, a checkbox
switches them off.

## Embedded tables (`schema-embed-array`)

The `schema-embed-array` type stores an array of custom sub-objects on the entity itself, for example several
identification documents of a person. It is the lightweight alternative to a separate entity type that is linked
through `RelatedEntities`: use it for entries that have no life of their own (no separate record, permissions or
list view). It generalizes the `attendance` type, which extends it
(see [`SchemaEmbedArrayDatatype`](schema-embed/schema-embed-array.datatype.ts)).

The inner fields are defined in the `additional` config of the field, in the same format as entity `attributes`.
`isArray` is set automatically:

```json
"identificationDocuments": {
  "dataType": "schema-embed-array",
  "label": "Identification Documents",
  "additional": {
    "documentType": { "dataType": "string", "label": "Document Type" },
    "documentNumber": { "dataType": "string", "label": "Document Number" },
    "issueDate": { "dataType": "date", "label": "Issue Date" }
  }
}
```

**Display and editing**

- In forms, the field shows a summary of its entries with a button that opens a popup with the full table.
  Each entry is added or edited in a popup of its own.
- Wherever the value is only displayed (e.g. in table columns), the first column's values of the first entries are
  shown (e.g. "Passport, ID Card +1 more"). Hovering shows a preview table with all entries.

**Admin UI**

Admins define the inner fields in [`SchemaEmbedColumnsDialogComponent`](schema-embed/schema-embed-columns-dialog/schema-embed-columns-dialog.component.ts),
which adds, edits, removes and reorders them (their order is the order of the columns).
The same popup is opened from the settings of the field in the field editor and from the
`EmbeddedArrayData` section of the details view, so both configure the columns the same way.

Each inner field is edited in the normal field editor (`AdminEntityFieldComponent`), which is given
the entries' stand-in record type (`createEmbeddedEntityType`) as its `entityType`. The inner fields
are that type's schema, so the editor treats them like the fields of a record type - including the
uniqueness of their ids and labels. Only the options that an inner field does not support yet are
hidden there ([#4841](https://github.com/Aam-Digital/ndb-core/issues/4841)).

**Inner fields** behave like the fields of a record: they can use any datatype and the same `validators`
(e.g. `readonlyAfterSet` locks a value once its entry has been saved). Inner fields left empty are not stored.
Not supported yet:

- the `uniqueId` validator (ignored for inner fields)
- default values for new entries
- file and photo fields, which are attached to a record rather than to an entry, so the Admin UI
  does not offer them as a column type ([#4624](https://github.com/Aam-Digital/ndb-core/issues/4624))
- an embedded table inside an embedded table (not offered in the Admin UI)

**Panel in the entity details**

The `EmbeddedArrayData` component shows the entries as a table in a panel of the entity details view, like a list of
related records. Its config is:

- `property`: the entity field of type `schema-embed-array`
- `columns` (optional): the inner fields to show, as ids or column config objects that override the field details,
  e.g. `{ "id": "issueDate", "visibleFrom": "md" }`. Defaults to all inner fields.
- `editable` (optional, default `true`): whether entries can be added and edited.

```json
{
  "title": "Identification Documents",
  "components": [
    {
      "component": "EmbeddedArrayData",
      "config": {
        "property": "identificationDocuments",
        "columns": ["documentType", "documentNumber", { "id": "issueDate", "visibleFrom": "md" }]
      }
    }
  ]
}
```

Saving an entry in this panel saves the entity directly, as the panel is not part of an entity form with a "Save"
button. Like a save of the form, this then offers to update the linked records whose automation rules (inherited
fields) use this field, e.g. a parent record collecting the entries of its sub-records with `"aggregation": "add"`.
Users without the permission to update the field only see the entries (read-only). See the full example in
[`Config_CONFIG_ENTITY.json`](../../../assets/base-configs/all-features/Config_CONFIG_ENTITY.json).

**Records linked through an inner entity field**

If an inner field references other records (`"dataType": "entity"`), the `RelatedEntities` section of the referenced
record lists the records whose entries link it. For example, a School has the embedded table "contactPersons" with the
inner fields `user` (a User) and `role`: the details view of a User can list the Schools where that User is a contact
person. A column id `"<field>.<inner field>"` shows the inner field of the entries linking the User (not those of other
contact persons), e.g. the User's role at each School. Such a column cannot be sorted
(see `DisplayRelatedEmbeddedFieldComponent`). The Admin UI offers these inner fields as columns of the section,
e.g. "Contact Persons -> Role":

```json
{
  "component": "RelatedEntities",
  "config": {
    "entityType": "School",
    "columns": ["name", "contactPersons.role"]
  }
}
```

**Export**

Exports format each inner field like a top-level field of the same type (e.g. names of referenced records, option
labels, dates). An embedded table offers these columns ("preselected": selected by default in the export dialog when
the field is shown in the list):

| Column                                                           | Example                                                 | Preselected |
| ---------------------------------------------------------------- | ------------------------------------------------------- | ----------- |
| `Identification Documents`                                       | `Passport, 12345, 2020-01-01; ID Card, 678, 2022-05-10` | yes         |
| `Identification Documents (Document Type)` (one per inner field) | `Passport; ID Card`                                     | no          |
| `Identification Documents (number of entries)`                   | `2`                                                     | yes         |

Entries are separated by `;`. In the columns per inner field, an empty value keeps its place (e.g. `; Sick`), so the
values of one entry are at the same position in every column. A single embedded object (`schema-embed` without
`isArray`) is exported as one column per inner field. See
[`schema-embed-export-columns.ts`](schema-embed/schema-embed-export-columns.ts).

**Not yet configurable in the Admin UI:** the inner fields of a datatype that takes them from a class
(`embeddedType`, e.g. `attendance`). The columns editor only shows what is in `additional`, so it is not offered
for those; define their overrides in the config JSON until it handles the effective schema.

**For developers:** a subclass can set `embeddedType` to a class with `@DatabaseField()` annotations instead of (or in
addition to) defining the inner fields in `additional`; the config is merged over the annotations. See
[`SchemaEmbedDatatype`](schema-embed/schema-embed.datatype.ts) and `AttendanceDatatype`
(`AttendanceItem` as `embeddedType`).

**For developers: editing an entry.** While an entry is edited in its popup, it is wrapped as
[`EmbeddedEntity`](../entity/model/embedded-entity.ts), an `Entity` with the inner fields as schema, so that it goes
through the standard entity form logic (`EntityFormService.createEntityForm` and `applyChanges`) like a record.
The entry is still stored as a plain object: the popup turns it back with `toEntryValue()` and passes only the change
of this entry on (see [`schema-embed-array-entry-change.ts`](schema-embed/schema-embed-array-entry-change.ts)).
Code that treats an `Entity` as a saved document handles the wrapper explicitly:

- `EntityMapperService` refuses to save it on its own; the record holding it is saved instead.
- `EntityAbility` checks it against the field of the record holding it (`getRoot()`, also for nested entries).
  Its inner fields get no validators from permission rule conditions, which refer to the record's fields
  (see [Permissions](../permissions/README.md)).
- The email client selects templates and links notes for the record holding it (`getSavedRecord()`).

## Customizing how values are sorted in tables

By default, table columns are sorted on the readable value of the field.
Some datatypes store arrays or complex objects whose raw value cannot be compared meaningfully,
or want to sort by some metadata rather than the displayed text.

Override the `sortValue` method to return a comparable primitive (a `number` or `string`)
for a given field value. Return `undefined` to fall back to the default sort logic.

```
override sortValue(value: SpecialObject): number | string | undefined {
  // e.g. sort configurable enums by their configured ordinal position
  // rather than alphabetically by their label
  return value?._ordinal;
}
```

`EntitiesTableComponent` builds a map of these `sortValue` functions per column
and passes them to `tableSort`, so the ordering you define here is applied in lists that sort in memory.
Lists that page on the server (`PaginatedDataSource`) sort in the database by the stored value instead.

## Registering the new Datatype

Provide your datatype service using Angular dependency injection:
`{ provide: DefaultDatatype, useClass: MyCustomDatatype, multi: true },`

The EntitySchemaService, that handles all data transformations, and other platform modules automatically pick up your datatype
and use it for any entity properties that use the `dataType` identifier of your implementation.

## Implementing a custom EditComponent

To provide a custom UI, implement an Angular component that extends `CustomFormControlDirective` and implements the `EditComponent` interface, then configure it for the datatype as shown above.

See [Entity Form components](../entity-details/form/README.md#creating-a-custom-form-control) for the `CustomFormControlDirective` base class and its reactive API — it handles the `MatFormFieldControl` plumbing so parent components can use your component like a simple `matInput` field.

Your custom EditComponent should _not_ include a form field label.
This and other mat-form-field details are automatically added by the parent component.

The `EditComponent` interface shows the properties you can access from the current context
(i.e. the entity and field configuration).
These are automatically assigned to the component through the parent components and structure.
You can use these to provide a custom UI and functionality, possibly even accessing other form fields or properties of the current entity.

### Registering the new Component

In order to make a component accessible under a string ID required for the configuration system, you need to explicitly register it beyond the standard Angular imports:

```
constructor(components: ComponentRegistry) {
  components.addAll([
    [
      "EditMyCustom", // This string ID can be used in config objects, like `Datatype.editComponent`
      () =>
        // We import the components in this indirect way to support lazy-loading
        import("./edit-my-custom/edit-my-custom.component").then(
          (c) => c.EditMyCustomComponent,
        ),
    ],
  ]);
}
```

We usually implement this registration code in the constructor of the feature module.
It is important that this has been called before other components during runtime might try to access the component.
