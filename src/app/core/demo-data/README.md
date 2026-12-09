# Demo data

In demo mode, and whenever the setup assistant is asked for sample data, the app fills the
database with made-up records so that every screen has something to show.

Demo data is generated **from the configuration of the system it runs in**: the
`GenericDemoDataEngine` reads each entity type's schema and invents a value per field. A use case
does not need code to get demo data — it only needs entity types, and optionally a recipe
(`Config:DemoData`) to tune the result.

## How a record is filled

For each field, in this order:

1. the recipe's entry for that field (`valuePool`, `faker`, …)
2. a static `defaultValue`, used as it stands — unless the recipe says something about the
   field, or it is a dropdown, which always gets one of its options. A default that is computed
   (today, the current user, a value inherited from a linked record) is invented like any other
3. a **name heuristic**: `firstname`/`vorname` → a first name, `lastname`/`surname`/`nachname` →
   a surname, a plain `name` → a full name (or a surname when a first-name field sits next to it),
   `phone`/`tel…` → a phone number, `…mail…` → an email address
4. the **generator registered for the field's datatype**
5. otherwise the field is left empty

A field with a `required` validator never stays empty if its value can be invented safely.
A datatype nothing is registered for is left empty on purpose: a value its view cannot read is
worse than none. Today that is `file`, `photo`, `attendance`, `date-range`, `time-interval`,
`translatable-text`, `event-attendance-map`, `external-profile` and `template-export-file`.
Register a generator for one (see below) and it fills itself, here and in every use case.

**References are filled in a second pass**, once every type has records, by sampling the records of
the field's target type(s). This is why creation order does not matter and why self-references and
multi-target references work. Only references that are still empty are filled, so links a generator
set itself are kept. On a type with a generator of its own, references are left to that generator -
it decides what its records relate to - unless the recipe names the field.

## The recipe: `Config:DemoData`

A JSON document imported with the base config, keyed by entity type. Everything is optional.

```json
{
  "_id": "Config:DemoData",
  "data": {
    "Child": {
      "count": 120,
      "fields": {
        "projectNumber": { "faker": "string.numeric", "fakerArgs": [5] },
        "dateOfBirth": { "min": 6, "max": 20 },
        "gender": { "ids": ["M", "F"] },
        "admissionDate": { "yearsPast": 10 },
        "motherTongue": { "valuePool": ["Hindi", "Bengali", "Urdu"] },
        "dropoutDate": { "nullProbability": 0.8, "after": "admissionDate" },
        "dropoutType": { "onlyIf": "dropoutDate" },
        "inactive": { "valuePool": [true], "onlyIf": "dropoutDate" }
      },
      "samples": [{ "interests": "Cricket and music", "remarks": "Very motivated." }]
    }
  }
}
```

Per type: `count` (how many records, `0` for none) and `samples`. A type a generator of its own
takes care of ignores `count`: that generator decides how many records it writes. Per field: `valuePool`,
`faker` + `fakerArgs`, `nullProbability`, `after`, `onlyIf`, plus any option the field's datatype
understands (`min`/`max`, `ids`, `yearsPast`).

**A type a generator adds to without owning needs `count: 0`.** An activity type of the attendance
config is the case to know about: the activity generator writes activities with participants and
events, and the engine would add its own records of that type on top - realistic in their fields,
but part of no activity. `RecurringActivity` in the use cases here is set to `0` for that reason.
A type that doubles as an ordinary record type (`School` in [All Features]) keeps its own `count`,
because the use case wants those records in their own right.

- **`samples`** are hand-written records that set several fields together, one drawn per record —
  how the note stories work. Use them for text that should read like the real thing, in the
  language of the use case; the fields a sample does not mention are generated as usual.
- **`faker`** names a method of [faker.js](https://fakerjs.dev/api/) by path, for fields whose
  meaning neither the datatype nor the name reveals. An unknown path leaves the field empty.
- **`after`** keeps a date on or after another field's date. Each field is generated on its own,
  so without it a record can drop out before it was admitted.
- **`onlyIf`** ties a field to another one: it is generated only for the records that have a
  value there. Without it the fields of one event are independent dice rolls, and a record ends
  up with a dropout reason but no dropout date.
  The framework's own fields are left alone, except `inactive` and `anonymized`: a recipe that
  names one of those sets it like any other field, which is how a use case gets archived records
  and a filter that is not empty. What identifies a record, or records who touched it, stays ours.

Multi-lingual values work anywhere in the recipe: `getConfig` resolves them to the active language
before the engine reads them.

**Use cases hosted elsewhere** (loaded through `external-sources.json`) carry their own recipe in
their own repository, next to their config. That is the supported way for a partner to control
their sample data without a change here.

## Teaching a datatype

Register a generator next to the datatype itself, with no change to anything here:

```typescript
@Injectable()
export class MyDatatypeDemoValueGenerator implements DemoValueGenerator {
  readonly dataType: string = MyDatatype.dataType;

  generate(field: EntitySchemaField, { faker, options }: DemoValueContext) {
    return faker.lorem.word();
  }
}

// in the feature's module
{ provide: DEMO_VALUE_GENERATOR, useClass: MyDatatypeDemoValueGenerator, multi: true }
```

`options` holds the recipe's remaining keys for the field, so a generator can take parameters
(`min`, `max`, `ids`, …) without the engine knowing about them.
`LocationDemoValueGenerator` in `features/location/` is a working example.

Two optional members let a datatype keep the rest of what it knows about itself:

- **`store(raw, field, context)`** turns a value the recipe or a sample spells out into what
  the datatype stores - a dropdown resolves an id to its option. Without it the value is
  stored as it stands.
- **`ignoresStaticDefault`** says a record gets a generated value even where the field has a
  configured default, so that a dropdown does not show the same option on every record.

## When a generator of its own is needed

Some data cannot be described field by field: a series of records year after year, attendance
spread over events, the fixed `demo` and `demo-admin` accounts. Those keep a
`DemoDataGenerator` subclass, registered in `demo-data.module.ts`.

Such a generator:

- declares the types it creates in `ownedEntityTypes`, so the engine leaves them alone
- reads the engine's records from `DemoEntityStore` (e.g. `get("Child")`) instead of injecting
  another generator
- writes only the fields its own logic is about, and calls
  `GenericDemoDataEngine.fillRemainingFields(record, type)` for the rest — otherwise its records
  miss everything else the use case configured on that type
- must not assume the field names of one use case. Check the schema (`schema.has(...)`) before
  writing a field that only some use cases have.
- takes every random value from the seeded `faker`, never `Math.random()`, and gives each record
  an id from it as well (`createEntityOfType("Type")` does that, otherwise
  `new Note(faker.string.uuid())`). The seed is what keeps the demo data identical on every
  start and the e2e screenshots stable.

## Key files

- `generic/generic-demo-data-engine.ts` — the engine and its two passes
- `generic/demo-data-spec.ts` — the recipe format
- `generic/demo-value-generator.ts` — the `DEMO_VALUE_GENERATOR` extension point
- `generic/core-demo-value-generators.ts` — the generators for the core datatypes
- `generic/demo-name-heuristics.ts` — the field-name rules
- `generic/demo-entity-store.ts` — the generated records, shared between generators
- `demo-data.service.ts` — runs every generator, then the linking pass, then saves
- `demo-data-initializer.service.ts` — demo mode: accounts, login, triggering generation
- `faker.ts` — the seeded faker instance
