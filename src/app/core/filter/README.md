# Filters and Conditions

Wherever records are selected by a configurable rule, the rule is a `DataFilter`:
a MongoDB-style query as understood by [ucast](https://github.com/stalniy/ucast),
e.g. `{ "gender": "F", "dateOfBirth": { "$gte": "2010-01-01" } }`.
This module holds the filter UI of lists and the shared code to evaluate these queries.

## Where conditions are used

| Use                                    | Configured in                                                  | Evaluated by                                                                                                                                                                                              |
| -------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List filters (filter UI) and prefilter | `filters` and `filter` of a list view                          | in memory, or CouchDB for lists of an online-only session (see [Engines](#engines))                                                                                                                       |
| Related entities                       | the relation property and `filter` of the related entities tab | in memory, or CouchDB as above                                                                                                                                                                            |
| Matching entities, roll call setup     | `prefilter` / `filter` of the view                             | in memory                                                                                                                                                                                                 |
| Entity select                          | `validators.selectionCondition` of an entity field             | in memory, on the record with its unsaved form values                                                                                                                                                     |
| Display conditions                     | `displayCondition` of a form field or field group              | in memory, on the record with its unsaved form values                                                                                                                                                     |
| Conditional colors                     | `color` of an entity type                                      | in memory                                                                                                                                                                                                 |
| Delete / anonymize cascades            | the reference fields of the record types                       | a database query (`EntityRelationsService`, built with `referenceIdCondition` and normalized like list queries) where the database supports queries, otherwise checked in code on all records of the type |
| Permissions                            | `conditions` of the rules in `Config:Permissions`              | CASL on the stored format, see [permissions](../permissions/README.md)                                                                                                                                    |
| Notification rules                     | the conditions of a notification rule                          | aam-services backend, on the stored format                                                                                                                                                                |

## Writing a condition

**Values in the stored format.** Compare a field with its value as it is saved in the database:
the id of a dropdown option (`{ "gender": "F" }`), the id of a referenced record,
`"YYYY-MM-DD"` for a `date-only` field and `"YYYY-MM"` for a `month` field.
Records are matched in this format everywhere, also in memory (see [Engines](#engines)).
Older configs address dropdown options by their object (`{ "gender.id": "F" }`), which still works,
except in permissions: they are matched on the stored document as it is, so use the stored path (`{ "gender": "F" }`) there.
Values that only the entity has, like a getter of the entity class or the `age` of a date of birth
(`{ "dateOfBirth.age": { "$gte": 18 } }`), can be used in memory, but not in a database query,
and not for the properties of embedded fields, whose entries are only matched in the stored format.

**Dates are compared by day.** For a `date` field (a timestamp), compare with a day (`"YYYY-MM-DD"`) using `$gte`, `$gt`, `$lte` or `$lt`:
the day becomes the start or end of that day in local time (see `toStoredDayBound` of the datatypes). A `month` counts as its first day.
For one day, use both bounds (`{ "date": { "$gte": "2024-01-15", "$lte": "2024-01-15" } }`):
an equality (`{ "date": "2024-01-15" }`) matches by day in memory, but not in a database query.

**Multi-value fields** match if one of their values matches: `{ "category": { "$elemMatch": { "$eq": "A" } } }`
or `{ "category": { "$elemMatch": { "$in": ["A", "B"] } } }`.

**Embedded fields** (like the entries of an `attendance` field) are addressed by a dotted path (`attendance.status`).
A condition on one entry is wrapped in `$elemMatch`: `{ "attendance": { "$elemMatch": { "status": "ABSENT" } } }`.
Inside `$elemMatch`, write several conditions on the same entry as keys of one object, never with `$and` or `$or`:
the in-memory engine rejects both there. Alternatives go outside, as an `$or` of `$elemMatch` conditions.
The conditions editor offers the properties of embedded fields, listed in place of the embedded field,
and stores a row on one as such a condition on an entry (`FilterService.getConditionFields` and `editorRowToCondition`);
two rows on the same embedded field may match different entries.
Permissions and notification rules match the stored documents, which do not support conditions on the entries
of an embedded field, so there the editor offers an embedded field only as a whole.

**"Not defined"** (`createEmptyValueFilter`) matches a missing, `null` or empty value (and an empty list for multi-value fields).
For an embedded list it matches records without entries or with at least one entry without a value.

**Negation** (`$ne`, `$nin`) inside `$elemMatch` matches records with at least one entry not having the value.

**Placeholders** in the values of a `selectionCondition` (and only there) are resolved before the condition is evaluated:
`"$current_record.<fieldId>"` stands for a field of the record being edited,
`"$current_user"` for the logged-in user's profile record and `"$current_user.<fieldId>"` for one of its fields,
see `DynamicPlaceholderValueService.resolveConditionPlaceholders`. A row referencing an empty field
(or the user without a linked profile) is left out.

## Engines

| Engine                                        | Used for                        | Pitfalls                                                                                                                                                      |
| --------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| in memory: `FilterService.getFilterPredicate` | everything evaluated in memory  | a comparison with a missing value counts as equal (add `$exists: true`); no `$and`/`$or` in `$elemMatch`                                                      |
| CouchDB Mango, via `PaginatedDataSource`      | lists of an online-only session | case-insensitive `$regex` is rewritten to `(?i)` (`convertToCouchRegex`); values only the entity has cannot be queried                                        |
| pouchdb-find                                  | `MemoryPouchDatabase` in tests  | gets an `$and` of several `$or` wrong                                                                                                                         |
| CASL (`EntityAbility`, replication-backend)   | permissions                     | its own, stricter matcher on the record converted to the stored format; matches conditions in the stored format like in memory (see `entity-ability.spec.ts`) |

Both the in-memory engine and the database query normalize a condition first (`toStoredFormatCondition` in `stored-format.ts`):
old `.id` keys, the stored paths of embedded fields (like the tuples of an old attendance field) and the day bounds of date fields.
In memory, `FilterService` then matches each record converted to the stored format (`toStoredFormatRecord`),
once per saved revision of a record.
Conditional colors (`Entity.getColorWithConditions`) are matched by `FilterService` as well,
through `Entity.matchColorConditionsWith`, which the app calls at its start (`color-conditions.app-initializer.ts`).
The `MockEntityMapperService` of the unit tests uses the same engine (`createFilterPredicate` in `utils/filter-compare-utils.ts`),
but on the entity as it is.
The engine compares with `extendedCompare`, so that a `Date` matches a day string and a dropdown option object matches its id.

## Key files

- `filters/filters.ts` — `DataFilter`, the `Filter` base class of the list filter UI, helpers to combine conditions,
  the "not defined" condition and the `$current_record` / `$current_user` placeholder helpers
- `filter-generator/filter-generator.service.ts` — builds the list filters from config, including those for embedded fields
- `embedded-field-filter.ts` — turns a condition on a property of an embedded field into one on the embedding field,
  and defines "not defined" for it; used by list filters, `FilterService` and `EntityRelationsService`
- `../entity/default-datatype/default.datatype.ts` (`referenceIdCondition`) — "the field contains one of these ids",
  for both single-value and multi-value fields (`$in` also matches an element of a list); used by list filters and `EntityRelationsService`
- `../entity/entity-mapper/entity-relations.service.ts` (`referenceConditions`) — "the record links to this record",
  in every shape the link may be stored in, also inside the entries of an embedded field;
  used by related entities and the delete / anonymize cascades
- `filters/*Filter.ts` — the filter types offered in lists (dropdown, entity, date, boolean, prebuilt);
  an entity filter offers the records of the types the field allows, plus the other ids the loaded records link to
  (records of other types by their name, ids no record is loaded for as they are)
- `filter.service.ts` — the in-memory engine; the fields a condition can be set on (also the properties of embedded fields)
  and the stored form of a condition on such a field (`editorRowToCondition`), used by the conditions editor;
  and `alignEntityWithFilter` to pre-fill a new record so that it matches a condition
  ("Add new" in related entities and the entity select): it applies the conditions requiring one specific value,
  also for an entry of an embedded field, and converts the stored values through the field's datatype
- `required-values.ts` — the one value (or the embedded entry) a condition requires, in the stored format, for `alignEntityWithFilter`
- `stored-format.ts` — normalizes conditions and converts records to the stored format, for the in-memory engine and database queries
