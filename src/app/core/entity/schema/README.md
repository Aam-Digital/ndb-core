# Entity Schema

The Entity Schema defines details of the properties of an entity type.
We define an entity type and its schema in code through a plain TypeScript class and some custom annotations.
See the _Create a New Entity Type_ how-to guide for background and practical considerations.

An example of a schema definition:

```ts
@DatabaseEntity("Note") // configures the database prefix to be used by the Schema system
class Note extends Entity {
  @DatabaseField() children: Child[];
  @DatabaseField() text: string = "default text";
  @DatabaseField() date: Date; // dataType is inferred from the TypeScript type
  @DatabaseField({ dataType: "month" }) reportingMonth: Date; // sets a specific dataType how this value will be written to the database
}
```

When entities are [loaded or saved](../README.md#loading-saving-and-deleting-data), the schema drives how their data is transformed:

1. The `EntitySchemaService` takes care of data transformations based on the schema of that entity type.
2. Data from the database is "loaded" into an entity instance, combining the raw data
   with its entity class (via the `EntityMapperService` together with the `EntitySchemaService`).
3. The entity classes themselves only define the schema through the `@DatabaseEntity` and `@DatabaseField` decorators
   and are otherwise simple TypeScript objects.

Saving works the same way in reverse: the `EntitySchemaService` transforms the entity object into the format to be persisted into the database.

`EntitySchemaService` manages a registry of "data types",
i.e. transformation functions that will be called for a specific schema field's dataType.

Basic data transformations for `string`, `number`, `date` and `month` are supported by default.
You can register your own types by implementing services extending `DefaultDatatype` and
providing these through Angular dependency injection using `multi: true`.
Also see [Create a New Datatype](../../basic-datatypes/README.md).

## Schema options

The schema definitions contain information regarding the schema transformation as well as how a property can be displayed.
The `EntitySchemaField` interface (`entity-schema-field.ts`) shows all configuration options.
If the `editComponent` and the `viewComponent` are not set, the default components of this property's datatype will be used.
The `description` field allows adding further explanation which will be displayed as a tooltip.

The most common options:

```ts
@DatabaseField({
  label: "Field Label",          // display label (translatable)
  dataType: "configurable-enum", // dataType identifier (default: inferred from the TypeScript type)
  additional: "genders",         // extra config of the dataType (e.g. enum id, entity type)
  isArray: true,                 // array of values
  description: "Tooltip text",   // help text
  anonymize: "retain",           // kept when anonymizing: "retain" | "retain-anonymized"
})
```

## Generic Entity functionalities

### Metadata (created, updated)

Each record automatically holds basic data of timestamp and user who created and last updated the record
(see the `Entity` base class in `../model/entity.ts`).
The metadata is set on every save through the `EntityMapperService`, with the clock of the saving device.

The fields are internal (`internalField`): they are left out of forms, field pickers and imports.
Unlike hidden ones such as `_rev`, they are `internalField: "visible"`, like `_id`, `inactive` and `anonymized`:
the admin list editor offers them as list columns. For an embedded field like `created`,
it offers the properties inside it instead (`created.at`, `created.by`), as list columns as well as list filters.
Exports offer them as optional columns, which are only preselected when the list shows the column
(see `buildExportColumnResolvers`).
The user (`by`) holds the id of the record the logged-in account belongs to (usually a `User`, but any type with user accounts),
`PublicForm:<id>` for a public form submission, or an old login name without type prefix.
It is declared as a link to `User` (the type of an id without prefix). Lists and exports show any record by the type in its id,
and the list filter also offers the other ids found in the records.
Internal fields never link records to each other (see `EntityRelationsService`):
deleting or merging a user does not change the records they saved.
A config entry for a core internal field never changes its `internalField` value or label
(see `EntityConfigService.addConfigAttributes`).

## Key files

- `entity-schema.service.ts` — `EntitySchemaService`, runs dataType transformations when loading/saving entities
- `entity-schema-field.ts` — `EntitySchemaField` interface, all per-field schema options (`dataType`, `label`, `editComponent`, `anonymize`, …)
- `entity-schema.ts` — `EntitySchema`, the map of field id → field config for an entity type
- `../database-field.decorator.ts` — `@DatabaseField()` registers a property in the schema
- `../database-entity.decorator.ts` — `@DatabaseEntity()` registers the entity type and its DB prefix
- `../default-datatype/default.datatype.ts` — `DefaultDatatype`, base class for dataType transformations
- `../entity-mapper/entity-mapper.service.ts` — `EntityMapperService`, public API to load/save entities
