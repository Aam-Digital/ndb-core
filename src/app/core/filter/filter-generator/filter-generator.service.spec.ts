import { TestBed } from "@angular/core/testing";
import { FilterGeneratorService } from "./filter-generator.service";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import {
  BooleanFilterConfig,
  PrebuiltFilterConfig,
} from "../../entity-list/EntityListConfig";
import { Note } from "../../../child-dev-project/notes/model/note";
import { defaultInteractionTypes } from "../../config/default-config/default-interaction-types";
import { ChildSchoolRelation } from "../../../child-dev-project/children/model/childSchoolRelation";
import moment from "moment";
import { mockEntityMapperProvider } from "../../entity/entity-mapper/mock-entity-mapper-service";
import { FilterService } from "../filter.service";
import {
  EMPTY_FILTER_OPTION_KEY,
  FilterSelectionOption,
  SelectableFilter,
} from "../filters/filters";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import {
  DatabaseEntity,
  entityRegistry,
  EntityRegistry,
} from "../../entity/database-entity.decorator";
import { EntitySchemaService } from "../../entity/schema/entity-schema.service";
import { ConfigurableEnumService } from "../../basic-datatypes/configurable-enum/configurable-enum.service";
import { getDefaultEnumEntities } from "../../basic-datatypes/configurable-enum/configurable-enum-testing";
import { EntityAbility } from "../../permissions/ability/entity-ability";
import { entityAbilityFactory } from "../../permissions/ability/testing-entity-ability-factory";
import { DefaultDatatype } from "../../entity/default-datatype/default.datatype";
import { ConfigurableEnumDatatype } from "../../basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype";
import { BooleanDatatype } from "../../basic-datatypes/boolean/boolean.datatype";
import { EntityDatatype } from "../../basic-datatypes/entity/entity.datatype";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";
import { DateOnlyDatatype } from "../../basic-datatypes/date-only/date-only.datatype";
import { DateRangeDatatype } from "../../basic-datatypes/date-range/date-range.datatype";
import { StringDatatype } from "../../basic-datatypes/string/string.datatype";
import { LongTextDatatype } from "../../basic-datatypes/string/long-text.datatype";
import { EmailDatatype } from "../../basic-datatypes/string/email.datatype";
import { UrlDatatype } from "../../basic-datatypes/string/url.datatype";
import { EntityActionsService } from "../../entity/entity-actions/entity-actions.service";
import { DynamicPlaceholderValueService } from "../../default-values/x-dynamic-placeholder/dynamic-placeholder-value.service";
import { DateFilter } from "../filters/dateFilter";
import { StringFilter } from "../filters/stringFilter";
import { TranslatableTextFilter } from "../filters/translatableTextFilter";
import { BooleanFilter } from "../filters/booleanFilter";
import { ConfigurableEnumFilter } from "../filters/configurableEnumFilter";
import { EntityFilter } from "../filters/entityFilter";
import { FormFieldConfig } from "../../common-components/entity-form/FormConfig";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import {
  EntitySchemaField,
  PLACEHOLDERS,
} from "../../entity/schema/entity-schema-field";
import { CurrentUserSubject } from "app/core/session/current-user-subject";
import { expectArrayWithExactContents } from "../../../utils/test-utils/array-test-utils";
import { AttendanceItem } from "../../../features/attendance/model/attendance-item";
import { EventAttendanceMapDatatype } from "../../../features/attendance/deprecated/event-attendance-map.datatype";
import { SchemaEmbedDatatype } from "../../basic-datatypes/schema-embed/schema-embed.datatype";
import { UpdateMetadata } from "../../entity/model/update-metadata";
import { UpdateMetadataDatatype } from "../../entity/model/update-metadata.datatype";
import { AttendanceDatatype } from "../../../features/attendance/model/attendance.datatype";
import { defaultAttendanceStatusTypes } from "../../config/default-config/default-attendance-status-types";

describe("FilterGeneratorService", () => {
  let service: FilterGeneratorService;
  let filterService: FilterService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        FilterGeneratorService,
        FilterService,
        EntitySchemaService,
        DynamicPlaceholderValueService,
        ConfigurableEnumService,
        ...mockEntityMapperProvider(getDefaultEnumEntities()),
        { provide: EntityRegistry, useValue: entityRegistry },
        {
          provide: EntityAbility,
          useFactory: entityAbilityFactory,
          deps: [EntitySchemaService],
        },
        // only the datatypes of the entity schemas under test, rather than a whole module
        {
          provide: DefaultDatatype,
          useClass: ConfigurableEnumDatatype,
          multi: true,
        },
        { provide: DefaultDatatype, useClass: BooleanDatatype, multi: true },
        { provide: DefaultDatatype, useClass: EntityDatatype, multi: true },
        { provide: DefaultDatatype, useClass: DateDatatype, multi: true },
        { provide: DefaultDatatype, useClass: DateOnlyDatatype, multi: true },
        { provide: DefaultDatatype, useClass: DateRangeDatatype, multi: true },
        { provide: DefaultDatatype, useClass: StringDatatype, multi: true },
        { provide: DefaultDatatype, useClass: LongTextDatatype, multi: true },
        { provide: DefaultDatatype, useClass: EmailDatatype, multi: true },
        { provide: DefaultDatatype, useClass: UrlDatatype, multi: true },
        {
          provide: DefaultDatatype,
          useClass: EventAttendanceMapDatatype,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: SchemaEmbedDatatype,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: UpdateMetadataDatatype,
          multi: true,
        },
        { provide: DefaultDatatype, useClass: AttendanceDatatype, multi: true },
        // EntityDatatype only uses this to offer entity actions, which filters don't
        { provide: EntityActionsService, useValue: {} },
      ],
    });
    service = TestBed.inject(FilterGeneratorService);
    filterService = TestBed.inject(FilterService);
    await TestBed.inject(ConfigurableEnumService).preLoadEnums();
  });

  it("should create a boolean filter", async () => {
    @DatabaseEntity("BooleanFilterTestEntity")
    class BooleanFilterTestEntity extends Entity {}
    BooleanFilterTestEntity.schema.set("test", {
      dataType: "boolean",
      label: "test Property",
    });

    const filterConfig: BooleanFilterConfig = {
      id: "test",
      true: "On",
      false: "Off",
      type: "boolean",
    };

    const filter = (
      await service.generate([filterConfig], BooleanFilterTestEntity, [])
    )[0] as BooleanFilter<Entity>;

    expect(filter.label).toEqual("test Property");
    expect(filter.name).toEqual("test");
    expect(
      filter.options.map((option) => {
        return { key: option.key, label: option.label };
      }),
    ).toEqual([
      { key: "true", label: "On" },
      { key: "false", label: "Off" },
    ]);
  });

  it("should create a configurable enum filter", async () => {
    const interactionTypes = defaultInteractionTypes.map((it) =>
      expect.objectContaining({ key: it.id, label: it.label }),
    );
    const schema = Note.schema.get("category");

    let filterOptions = (
      await service.generate([{ id: "category" }], Note, [])
    )[0] as ConfigurableEnumFilter<Note>;

    expect(filterOptions.label).toEqual(schema.label);
    expect(filterOptions.name).toEqual("category");
    let comparableOptions = filterOptions.options.map((option) => {
      return { key: option.key, label: option.label };
    });

    // Enum options + empty option
    expect(comparableOptions).toHaveLength(interactionTypes.length + 1);
    expect(comparableOptions).toEqual(expect.arrayContaining(interactionTypes));

    try {
      // enum name in additional field
      const schemaAdditional = {
        id: "otherEnum",
        dataType: schema.dataType,
        additional: schema.additional,
      };
      Note.schema.set("otherEnum", schemaAdditional);

      filterOptions = (
        await service.generate([{ id: "otherEnum" }], Note, [])
      )[0] as ConfigurableEnumFilter<Note>;

      comparableOptions = filterOptions.options.map((option) => {
        return { key: option.key, label: option.label };
      });
      expect(comparableOptions).toHaveLength(interactionTypes.length + 1);
      expect(comparableOptions).toEqual(
        expect.arrayContaining(interactionTypes),
      );

      // enum as array
      const schemaArray: FormFieldConfig = {
        id: "otherEnum",
        dataType: schema.dataType,
        isArray: true,
        additional: schema.additional,
      };
      Note.schema.set("otherEnum", schemaArray);

      filterOptions = (
        await service.generate([{ id: "otherEnum" }], Note, [])
      )[0] as ConfigurableEnumFilter<Note>;
      comparableOptions = filterOptions.options.map((option) => {
        return { key: option.key, label: option.label };
      });
      expect(comparableOptions).toHaveLength(interactionTypes.length + 1);
      expect(comparableOptions).toEqual(
        expect.arrayContaining(interactionTypes),
      );

      const note = new Note();
      note["otherEnum"] = [
        defaultInteractionTypes[1],
        defaultInteractionTypes[2],
      ];

      expect(filter([note], filterOptions.options[2])).toEqual([note]);
      expect(filter([note], filterOptions.options[3])).toEqual([note]);
      expect(filter([note], filterOptions.options[4])).toEqual([]);
    } finally {
      // restore even on a failed assertion, the schema is shared across spec files
      Note.schema.delete("otherEnum");
    }
  });

  it("should create an entity filter", async () => {
    const school1 = new TestEntity();
    school1.name = "First School";
    const school2 = new TestEntity();
    school2.name = "Second School";
    await TestBed.inject(EntityMapperService).saveAll([school1, school2]);
    const csr1 = new ChildSchoolRelation();
    csr1.schoolId = school1.getId();
    const csr2 = new ChildSchoolRelation();
    csr2.schoolId = school2.getId();
    const csr3 = new ChildSchoolRelation();
    csr3.schoolId = school2.getId();
    const csr4 = new ChildSchoolRelation();
    csr4.schoolId = school1.getId();
    const schema = ChildSchoolRelation.schema.get("schoolId");
    const originalSchemaAdditional = schema.additional;
    const originalSchemaLabel = schema.label;
    schema.additional = TestEntity.ENTITY_TYPE;
    // the model itself defines no label for this field, it usually comes from the app config
    schema.label = "School";

    try {
      const filterOptions = (
        await service.generate([{ id: "schoolId" }], ChildSchoolRelation, [])
      )[0] as EntityFilter<TestEntity>;

      expect(filterOptions.label).toEqual(schema.label);
      expect(filterOptions.name).toEqual("schoolId");
      const allRelations = [csr1, csr2, csr3, csr4];
      const school1Filter: FilterSelectionOption<Entity> =
        filterOptions.options.find((opt) => opt.key === school1.getId());
      expect(school1Filter.label).toEqual(school1.name);
      expect(filter(allRelations, school1Filter)).toEqual([csr1, csr4]);
      const school2Filter: FilterSelectionOption<Entity> =
        filterOptions.options.find((opt) => opt.key === school2.getId());
      expect(school2Filter.label).toEqual(school2.name);
      expect(filter(allRelations, school2Filter)).toEqual([csr2, csr3]);
    } finally {
      // restore even on a failed assertion, the schema is shared across spec files
      schema.additional = originalSchemaAdditional;
      schema.label = originalSchemaLabel;
    }
  });

  it("creates an entity filter offering all entity types a reference field allows", async () => {
    @DatabaseEntity("FilterGeneratorMultiTypeRefTest")
    class MultiTypeRefEntity extends Entity {}
    MultiTypeRefEntity.schema.set("ref", {
      dataType: "entity",
      additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
    });

    const testEntity = TestEntity.create("Referenced TestEntity");
    const note = Note.create(new Date(), "Referenced Note");
    await TestBed.inject(EntityMapperService).saveAll([testEntity, note]);
    const refToTestEntity = Object.assign(new MultiTypeRefEntity(), {
      ref: testEntity.getId(),
    });
    const refToNote = Object.assign(new MultiTypeRefEntity(), {
      ref: note.getId(),
    });

    const [entityFilter] = await service.generate(
      [{ id: "ref" }],
      MultiTypeRefEntity,
      [],
    );

    expect(entityFilter).toBeInstanceOf(EntityFilter);
    const options = (entityFilter as EntityFilter<Entity>).options;
    const noteOption = options.find((o) => o.key === note.getId());
    expect(options.map((o) => o.key)).toContain(testEntity.getId());
    expect(filter([refToTestEntity, refToNote], noteOption)).toEqual([
      refToNote,
    ]);
  });

  describe("links found in the data", () => {
    @DatabaseEntity("FilterGeneratorOtherLinksTest")
    class OtherLinksEntity extends Entity {}

    it.each([
      ["limited to a type", TestEntity.ENTITY_TYPE],
      ["of any type", undefined],
    ])(
      "offers all linked records and ids without a record for a link field %s",
      async (_description, additional) => {
        OtherLinksEntity.schema.set("ref", { dataType: "entity", additional });
        const offered = TestEntity.create("Offered");
        const ofOtherType = Note.create(new Date(), "Of another type");
        await TestBed.inject(EntityMapperService).saveAll([
          offered,
          ofOtherType,
        ]);
        const records = [
          offered.getId(),
          ofOtherType.getId(),
          "PublicForm:1",
          "old-login",
        ].map((ref) => Object.assign(new OtherLinksEntity(), { ref }));

        const [entityFilter] = await service.generate(
          [{ id: "ref" }],
          OtherLinksEntity,
          records,
        );

        expect(entityFilter).toBeInstanceOf(EntityFilter);
        const options = (entityFilter as EntityFilter<Entity>).options;
        expect(options.map((o) => [o.key, o.label])).toEqual(
          expect.arrayContaining([
            [offered.getId(), "Offered"],
            [ofOtherType.getId(), "Of another type"],
            ["PublicForm:1", "PublicForm:1"],
            ["old-login", "old-login"],
          ]),
        );
        const publicFormOption = options.find((o) => o.key === "PublicForm:1");
        expect(filter(records, publicFormOption)).toEqual([records[2]]);
      },
    );
  });

  it("should create filters with all possible options on default", async () => {
    const fieldSchema = TestEntity.schema.get("rating");

    const child1 = new TestEntity();
    child1.rating = 1;
    const child2 = new TestEntity();
    child2.rating = 5;
    const child3 = new TestEntity();
    child3.rating = 1;

    const filter = (
      await service.generate([{ id: "rating" }], TestEntity, [
        child1,
        child2,
        child3,
      ])
    )[0] as SelectableFilter<TestEntity>;

    expect(filter.label).toEqual(fieldSchema.label);
    expect(filter.name).toEqual("rating");
    const comparableOptions = filter.options.map((option) => {
      return { key: option.key, label: option.label };
    });
    expectArrayWithExactContents(comparableOptions, [
      { key: "1", label: "1" },
      { key: "5", label: "5" },
      { key: EMPTY_FILTER_OPTION_KEY, label: "not defined" },
    ]);
  });

  it("should use values from a prebuilt filter", async () => {
    const today = moment().format("YYYY-MM-DD");
    const prebuiltFilter = {
      id: "someID",
      type: "prebuilt",
      label: "Date",
      default: "today",
      options: [
        {
          key: "today",
          label: "Today",
          filter: { date: today },
        },
        {
          key: "before",
          label: "Before today",
          filter: { date: { $lt: today } },
        },
      ],
    } as PrebuiltFilterConfig<Note>;

    const filterOptions = (
      await service.generate([prebuiltFilter], Note, [])
    )[0] as SelectableFilter<Note>;

    expect(filterOptions.label).toEqual(prebuiltFilter.label);
    expect(filterOptions.name).toEqual(prebuiltFilter.id);
    expect(filterOptions.options).toEqual(prebuiltFilter.options);
    expect(filterOptions.selectedOptionValues).toEqual([
      prebuiltFilter.default,
    ]);

    const todayNote = new Note();
    todayNote.date = new Date();
    const yesterdayNote = new Note();
    const notes = [todayNote, yesterdayNote];
    yesterdayNote.date = moment().subtract(1, "day").toDate();
    const todayFilter = filterOptions.options.find((f) => f.key === "today");
    expect(filter(notes, todayFilter)).toEqual([todayNote]);
    const beforeFilter = filterOptions.options.find((f) => f.key === "before");
    expect(filter(notes, beforeFilter)).toEqual([yesterdayNote]);
  });

  it("should create a date range filter", async () => {
    let generatedFilter = await service.generate([{ id: "date" }], Note, []);
    expect(generatedFilter[0]).toBeInstanceOf(DateFilter);
  });

  describe("filter for the created and last updated date of a record", () => {
    function recordWith(field: "created" | "updated", date?: Date) {
      const record = new TestEntity();
      if (date) {
        record[field] = new UpdateMetadata("user", date);
      }
      return record;
    }

    async function generatePredicate(field: string, selected: string[]) {
      const filter = (
        await service.generate([{ id: `${field}.at` }], TestEntity, [])
      )[0] as DateFilter<TestEntity>;
      filter.selectedOptionValues = selected;
      return filterService.getFilterPredicate(filter.getFilter());
    }

    it.each(["created", "updated"] as const)(
      "should match the whole days of the %s date, including the last day",
      async (field) => {
        const matches = await generatePredicate(field, [
          "2026-03-10",
          "2026-03-20",
        ]);

        // local calendar days: first and last moment of the days, and just outside them
        expect(matches(recordWith(field, new Date(2026, 2, 10, 0, 0)))).toBe(
          true,
        );
        expect(matches(recordWith(field, new Date(2026, 2, 15, 12, 0)))).toBe(
          true,
        );
        expect(
          matches(recordWith(field, new Date(2026, 2, 20, 23, 59, 59, 999))),
        ).toBe(true);
        expect(
          matches(recordWith(field, new Date(2026, 2, 9, 23, 59, 59, 999))),
        ).toBe(false);
        expect(matches(recordWith(field, new Date(2026, 2, 21, 0, 0)))).toBe(
          false,
        );
      },
    );

    it.each(["created", "updated"] as const)(
      "should find only the records without a %s date through 'no date defined'",
      async (field) => {
        const matches = await generatePredicate(field, [
          EMPTY_FILTER_OPTION_KEY,
        ]);

        expect(matches(recordWith(field))).toBe(true);
        expect(matches(recordWith(field, new Date(2026, 2, 12)))).toBe(false);
      },
    );
  });

  describe("filter for a period field (date-range)", () => {
    @DatabaseEntity("PeriodFilterTestEntity")
    class PeriodFilterTestEntity extends Entity {}
    PeriodFilterTestEntity.schema.set("period", {
      dataType: "date-range",
      label: "Period",
    });

    const day = (month: number, date: number) =>
      new Date(2026, month - 1, date);

    async function generatePeriodFilter(selectedDates: string[]) {
      const filter = (
        await service.generate([{ id: "period" }], PeriodFilterTestEntity, [])
      )[0] as DateFilter<PeriodFilterTestEntity>;
      filter.selectedOptionValues = selectedDates;
      return filterService.getFilterPredicate(filter.getFilter());
    }

    function entityWith(period?: { start?: Date; end?: Date }) {
      return Object.assign(new PeriodFilterTestEntity(), { period });
    }

    it.each([
      ["lies inside the dates", { start: day(3, 12), end: day(3, 15) }, true],
      ["covers the dates", { start: day(2, 1), end: day(6, 30) }, true],
      ["ends on the first date", { start: day(2, 1), end: day(3, 10) }, true],
      ["starts on the last date", { start: day(3, 20), end: day(4, 30) }, true],
      ["has no end date and started before", { start: day(3, 1) }, true],
      ["has no start date and ends within", { end: day(3, 12) }, true],
      ["ended before the dates", { start: day(1, 1), end: day(3, 9) }, false],
      ["starts after the dates", { start: day(3, 21), end: day(4, 1) }, false],
      ["has no end date and starts after", { start: day(3, 21) }, false],
      ["has no start date and ended before", { end: day(3, 5) }, false],
      ["is not set", undefined, false],
    ])(
      "should match a period that %s only if it overlaps",
      async (_, period, expected) => {
        const matches = await generatePeriodFilter([
          "2026-03-10",
          "2026-03-20",
        ]);

        expect(matches(entityWith(period))).toBe(expected);
      },
    );

    it("should match only the periods that end after the first date if there is no last date", async () => {
      const matches = await generatePeriodFilter(["2026-03-10", ""]);

      expect(matches(entityWith({ start: day(1, 1), end: day(3, 9) }))).toBe(
        false,
      );
      expect(matches(entityWith({ start: day(1, 1), end: day(3, 10) }))).toBe(
        true,
      );
      expect(matches(entityWith({ start: day(8, 1) }))).toBe(true);
    });

    it("should match only the records without a period with the empty option", async () => {
      const matches = await generatePeriodFilter([EMPTY_FILTER_OPTION_KEY]);

      expect(matches(entityWith())).toBe(true);
      expect(matches(entityWith({ start: day(3, 1) }))).toBe(false);
    });
  });

  it("should create a string filter for 'string' fields with default text edit component", async () => {
    const fieldSchema = TestEntity.schema.get("other");

    const filter = (
      await service.generate([{ id: "other" }], TestEntity, [])
    )[0];

    expect(filter).toBeInstanceOf(StringFilter);
    expect(filter.name).toBe("other");
    expect(filter.label).toBe(fieldSchema.label);
  });

  it("should create a string filter for 'long-text' fields", async () => {
    const fieldSchema: EntitySchemaField = {
      dataType: "long-text",
      label: "Notes Field",
    };
    TestEntity.schema.set("longText", fieldSchema);

    const filter = (
      await service.generate([{ id: "longText" }], TestEntity, [])
    )[0];

    expect(filter).toBeInstanceOf(StringFilter);

    TestEntity.schema.delete("longText");
  });

  it("should create a string filter for fields with explicit EditText / EditLongText edit component", async () => {
    TestEntity.schema.set("customEditField", {
      dataType: "string",
      editComponent: "EditLongText",
      label: "Custom Edit Field",
    });

    const filter = (
      await service.generate([{ id: "customEditField" }], TestEntity, [])
    )[0];

    expect(filter).toBeInstanceOf(StringFilter);

    TestEntity.schema.delete("customEditField");
  });

  it("should create a text filter searching all languages for 'translatable-text' fields", async () => {
    @DatabaseEntity("TranslatableTextFilterTestEntity")
    class TranslatableTextFilterTestEntity extends Entity {}
    TranslatableTextFilterTestEntity.schema.set("title", {
      dataType: "translatable-text",
      label: "Title",
    });
    const entity = new TranslatableTextFilterTestEntity();
    entity["title"] = { "en-US": "Monthly report", de: "Monatsbericht" };

    const filter = (
      await service.generate(
        [{ id: "title" }],
        TranslatableTextFilterTestEntity,
        [entity],
      )
    )[0];

    expect(filter).toBeInstanceOf(TranslatableTextFilter);
    expect(filter.label).toBe("Title");
  });

  it("should not create a string filter for string fields with a special edit component", async () => {
    TestEntity.schema.set("specialString", {
      dataType: "string",
      editComponent: "EditAge",
      label: "Special String Field",
    });
    const entityWithValue = new TestEntity();
    entityWithValue["specialString"] = "some value";
    const otherEntityWithValue = new TestEntity();
    otherEntityWithValue["specialString"] = "other value";

    const filter = (
      await service.generate([{ id: "specialString" }], TestEntity, [
        entityWithValue,
        otherEntityWithValue,
      ])
    )[0];

    expect(filter).not.toBeInstanceOf(StringFilter);
    expect(filter).toBeInstanceOf(SelectableFilter);

    TestEntity.schema.delete("specialString");
  });

  it("should generate a working $regex filter query from a generated string filter", async () => {
    const fieldSchema: EntitySchemaField = {
      dataType: "string",
      label: "Free Text Field",
    };
    TestEntity.schema.set("freeText", fieldSchema);

    const e1 = new TestEntity();
    e1["freeText"] = "Hello World";
    const e2 = new TestEntity();
    e2["freeText"] = "Something else";

    const filter = (
      await service.generate([{ id: "freeText" }], TestEntity, [e1, e2])
    )[0] as StringFilter<TestEntity>;

    filter.selectedOptionValues = ["hello"];
    expect(filter.getFilter()).toEqual({
      freeText: { $regex: "hello", $options: "i" },
    });

    const predicate = filterService.getFilterPredicate(filter.getFilter());
    expect([e1, e2].filter(predicate)).toEqual([e1]);

    TestEntity.schema.delete("freeText");
  });

  it("should set current User if PLACEHOLDER is selected", async () => {
    let user = new Entity();
    TestBed.inject(CurrentUserSubject).next(user);
    const placeholderUserFilter = {
      id: "userID",
      type: "prebuilt",
      label: "Current User",
      default: PLACEHOLDERS.CURRENT_USER,
      options: [{}, {}],
    } as PrebuiltFilterConfig<Note>;
    const filterData = (
      await service.generate([placeholderUserFilter], Note, [])
    )[0] as SelectableFilter<Note>;
    expect(filterData.selectedOptionValues).toEqual([user.getId()]);
  });

  it("should filter entities with empty values using configurable enum filter", async () => {
    @DatabaseEntity("EnumFilterTestEntity")
    class EnumFilterTestEntity extends Entity {}
    EnumFilterTestEntity.schema.set("enumField", {
      dataType: "configurable-enum",
      additional: "TestEnum",
      label: "Enum Field",
    });

    vi.spyOn(
      TestBed.inject(FilterGeneratorService)["enumService"],
      "getEnumValues",
    ).mockReturnValue([
      { id: "A", label: "A" },
      { id: "B", label: "B" },
    ]);

    // Create entities with various "empty" values
    const e1 = new EnumFilterTestEntity(); // undefined
    const e2 = new EnumFilterTestEntity();
    e2["enumField"] = null;
    const e3 = new EnumFilterTestEntity();
    e3["enumField"] = "";
    const e4 = new EnumFilterTestEntity();
    e4["enumField"] = { id: undefined };
    const e5 = new EnumFilterTestEntity();
    e5["enumField"] = { id: null };
    const e6 = new EnumFilterTestEntity();
    e6["enumField"] = { id: "" };
    const e7 = new EnumFilterTestEntity();
    e7["enumField"] = { id: "A" }; // valid

    const data = [e1, e2, e3, e4, e5, e6, e7];

    const filter = (
      await service.generate([{ id: "enumField" }], EnumFilterTestEntity, data)
    )[0] as ConfigurableEnumFilter<Entity>;

    const emptyOption = filter.options.find(
      (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
    );
    expect(emptyOption).toBeTruthy();

    const filtered = filterService.getFilterPredicate(emptyOption.filter);
    expect(data.filter((item) => filtered(item))).toEqual([
      e1,
      e2,
      e3,
      e4,
      e5,
      e6,
    ]);
  });

  it("should add empty option for generic selectable filters", async () => {
    const e1 = new TestEntity();
    e1.rating = 3;
    const e2 = new TestEntity();
    e2.rating = "" as any;
    const e3 = new TestEntity();
    e3.rating = null as any;
    const e4 = new TestEntity();

    const data = [e1, e2, e3, e4];

    const filter = (
      await service.generate([{ id: "rating" }], TestEntity, data)
    )[0] as SelectableFilter<TestEntity>;

    const emptyOption = filter.options.find(
      (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
    );
    expect(emptyOption).toBeTruthy();

    const filtered = filterService.getFilterPredicate(emptyOption.filter);
    expect(data.filter((item) => filtered(item))).toEqual([e2, e3, e4]);
  });

  it("should add empty option for entity reference filters", async () => {
    const school = new TestEntity();
    school.name = "First School";
    await TestBed.inject(EntityMapperService).saveAll([school]);

    const relationWithSchool = new ChildSchoolRelation();
    relationWithSchool.schoolId = school.getId();
    const relationWithNull = new ChildSchoolRelation();
    relationWithNull["schoolId"] = null;
    const relationWithUndefined = new ChildSchoolRelation();

    const data = [relationWithSchool, relationWithNull, relationWithUndefined];

    const schema = ChildSchoolRelation.schema.get("schoolId");
    const originalSchemaAdditional = schema.additional;
    schema.additional = TestEntity.ENTITY_TYPE;

    try {
      const filter = (
        await service.generate([{ id: "schoolId" }], ChildSchoolRelation, data)
      )[0] as EntityFilter<ChildSchoolRelation>;

      const emptyOption = filter.options.find(
        (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
      );
      expect(emptyOption).toBeTruthy();

      const filtered = filterService.getFilterPredicate(emptyOption.filter);
      expect(data.filter((item) => filtered(item))).toEqual([
        relationWithNull,
        relationWithUndefined,
      ]);
    } finally {
      // restore even on a failed assertion, the schema is shared across spec files
      schema.additional = originalSchemaAdditional;
    }
  });

  it("should handle array values (multi-select fields) and show invalid options correctly", async () => {
    @DatabaseEntity("TagsFilterTestEntity")
    class TagsFilterTestEntity extends Entity {}
    TagsFilterTestEntity.schema.set("tags", {
      dataType: "configurable-enum",
      additional: "TestEnum",
      label: "Tags",
      isArray: true,
    });

    vi.spyOn(
      TestBed.inject(FilterGeneratorService)["enumService"],
      "getEnumValues",
    ).mockReturnValue([
      { id: "VALID_A", label: "Valid A" },
      { id: "VALID_B", label: "Valid B" },
    ]);

    // Create entities with array values containing invalid enum IDs
    const e1 = new TagsFilterTestEntity();
    e1["tags"] = [
      { id: "VALID_A", label: "Valid A" },
      { id: "INVALID_X", label: "Invalid X" },
    ];
    const e2 = new TagsFilterTestEntity();
    e2["tags"] = [{ id: "INVALID_Y", label: "Invalid Y" }];
    const e3 = new TagsFilterTestEntity();
    e3["tags"] = [];

    const data = [e1, e2, e3];

    const filter = (
      await service.generate([{ id: "tags" }], TagsFilterTestEntity, data)
    )[0] as ConfigurableEnumFilter<Entity>;

    // Main assertion: invalid options should show the actual ID, not [object Object]
    const invalidOptionX = filter.options.find(
      (opt) => opt.key === "invalid:INVALID_X",
    );
    expect(invalidOptionX).toBeTruthy();
    expect(invalidOptionX.label).toBe("[Invalid: INVALID_X]");

    const invalidOptionY = filter.options.find(
      (opt) => opt.key === "invalid:INVALID_Y",
    );
    expect(invalidOptionY).toBeTruthy();
    expect(invalidOptionY.label).toBe("[Invalid: INVALID_Y]");

    // Verify filtering by invalid option works correctly
    const filteredByInvalidX = filterService.getFilterPredicate(
      invalidOptionX.filter,
    );
    expect(data.filter((item) => filteredByInvalidX(item))).toEqual([e1]);

    const emptyOption = filter.options.find(
      (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
    );
    expect(emptyOption).toBeTruthy();

    const filteredByEmpty = filterService.getFilterPredicate(
      emptyOption.filter,
    );
    expect(data.filter((item) => filteredByEmpty(item))).toEqual([e3]);
  });

  describe("filters for properties nested in an embedded field (e.g. childrenAttendance.participant)", () => {
    it("should create an entity filter for a reference nested in an embedded array field, matching if any entry has the selected value", async () => {
      @DatabaseEntity("EmbeddedAttendanceTestEntity")
      class EmbeddedAttendanceTestEntity extends Entity {}
      EmbeddedAttendanceTestEntity.schema.set("childrenAttendance", {
        dataType: "event-attendance-map",
        label: "Children attendance",
        additional: {
          participant: {
            dataType: "entity",
            label: "Participant",
            additional: TestEntity.ENTITY_TYPE,
          },
        },
      });

      const child1 = new TestEntity();
      child1.name = "Child One";
      const child2 = new TestEntity();
      child2.name = "Child Two";
      await TestBed.inject(EntityMapperService).saveAll([child1, child2]);

      const note1 = new EmbeddedAttendanceTestEntity();
      note1["childrenAttendance"] = [
        new AttendanceItem(undefined, undefined, child1.getId()),
      ];
      const note2 = new EmbeddedAttendanceTestEntity();
      note2["childrenAttendance"] = [
        new AttendanceItem(undefined, undefined, child2.getId()),
        new AttendanceItem(undefined, undefined, child1.getId()),
      ];
      const note3 = new EmbeddedAttendanceTestEntity(); // no attendance entries at all
      note3["childrenAttendance"] = [];
      const note4 = new EmbeddedAttendanceTestEntity();
      note4["childrenAttendance"] = [new AttendanceItem()]; // entry without a participant
      const allNotes = [note1, note2, note3, note4];

      const filterOptions = (
        await service.generate(
          [{ id: "childrenAttendance.participant" }],
          EmbeddedAttendanceTestEntity,
          allNotes,
        )
      )[0] as EntityFilter<TestEntity>;

      expect(filterOptions.label).toEqual("Children attendance -> Participant");
      expect(filterOptions.name).toEqual("childrenAttendance.participant");

      const child1Option = filterOptions.options.find(
        (opt) => opt.key === child1.getId(),
      );
      expect(child1Option.label).toEqual(child1.name);
      expect(filter(allNotes, child1Option)).toEqual([note1, note2]);

      const child2Option = filterOptions.options.find(
        (opt) => opt.key === child2.getId(),
      );
      expect(filter(allNotes, child2Option)).toEqual([note2]);

      const emptyOption = filterOptions.options.find(
        (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
      );
      // records without any attendance entries, or with an entry lacking a participant
      expect(filter(allNotes, emptyOption)).toEqual([note3, note4]);
    });

    it("should create a configurable-enum filter for a property nested in an embedded array field", async () => {
      @DatabaseEntity("EmbeddedEnumTestEntity")
      class EmbeddedEnumTestEntity extends Entity {}
      const enumAdditional = Note.schema.get("category").additional;
      EmbeddedEnumTestEntity.schema.set("logEntries", {
        dataType: "schema-embed",
        isArray: true,
        label: "Log Entries",
        additional: {
          type: {
            dataType: "configurable-enum",
            label: "Type",
            additional: enumAdditional,
          },
        },
      });

      const e1 = new EmbeddedEnumTestEntity();
      e1["logEntries"] = [{ type: defaultInteractionTypes[1] }];
      const e2 = new EmbeddedEnumTestEntity();
      e2["logEntries"] = [
        { type: defaultInteractionTypes[2] },
        { type: defaultInteractionTypes[1] },
      ];
      const e3 = new EmbeddedEnumTestEntity();
      e3["logEntries"] = [];
      const allEntities = [e1, e2, e3];

      const filterOptions = (
        await service.generate(
          [{ id: "logEntries.type" }],
          EmbeddedEnumTestEntity,
          allEntities,
        )
      )[0] as ConfigurableEnumFilter<EmbeddedEnumTestEntity>;

      expect(filterOptions.label).toEqual("Log Entries -> Type");

      const option1 = filterOptions.options.find(
        (opt) => opt.key === defaultInteractionTypes[1].id,
      );
      expect(filter(allEntities, option1)).toEqual([e1, e2]);

      const emptyOption = filterOptions.options.find(
        (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
      );
      expect(filter(allEntities, emptyOption)).toEqual([e3]);
    });

    it("matches the status of attendance entries, which they keep behind a getter, also for 'not defined'", async () => {
      @DatabaseEntity("EmbeddedAttendanceStatusTestEntity")
      class EmbeddedAttendanceStatusTestEntity extends Entity {}
      EmbeddedAttendanceStatusTestEntity.schema.set("attendance", {
        dataType: "attendance",
        isArray: true,
        label: "Attendance",
      });
      const allRecorded = recordWithAttendance(
        EmbeddedAttendanceStatusTestEntity,
        new AttendanceItem(attendanceStatus("PRESENT")),
        new AttendanceItem(attendanceStatus("ABSENT")),
      );
      const oneWithoutStatus = recordWithAttendance(
        EmbeddedAttendanceStatusTestEntity,
        new AttendanceItem(attendanceStatus("PRESENT")),
        new AttendanceItem(),
      );
      const noEntries = recordWithAttendance(
        EmbeddedAttendanceStatusTestEntity,
      );
      const allEntities = [allRecorded, oneWithoutStatus, noEntries];

      const statusFilter = (
        await service.generate(
          [{ id: "attendance.status" }],
          EmbeddedAttendanceStatusTestEntity,
          allEntities,
        )
      )[0] as ConfigurableEnumFilter<EmbeddedAttendanceStatusTestEntity>;
      expect(
        filter(allEntities, optionWithKey(statusFilter, "ABSENT")),
      ).toEqual([allRecorded]);
      expect(
        filter(
          allEntities,
          optionWithKey(statusFilter, EMPTY_FILTER_OPTION_KEY),
        ),
      ).toEqual([oneWithoutStatus, noEntries]);
    });

    it("filters a multi-value property nested in an embedded array field by its single values, counting an empty list as not defined", async () => {
      @DatabaseEntity("EmbeddedMultiEnumTestEntity")
      class EmbeddedMultiEnumTestEntity extends Entity {}
      EmbeddedMultiEnumTestEntity.schema.set("logEntries", {
        dataType: "schema-embed",
        isArray: true,
        label: "Log Entries",
        additional: {
          tags: {
            dataType: "configurable-enum",
            isArray: true,
            label: "Tags",
            additional: Note.schema.get("category").additional,
          },
        },
      });

      const [typeA, typeB, typeC] = defaultInteractionTypes.slice(1, 4);
      const e1 = new EmbeddedMultiEnumTestEntity();
      e1["logEntries"] = [{ tags: [typeA, typeB] }];
      const e2 = new EmbeddedMultiEnumTestEntity();
      e2["logEntries"] = [{ tags: [typeC] }, { tags: [] }];
      const allEntities = [e1, e2];

      const enumFilter = (
        await service.generate(
          [{ id: "logEntries.tags" }],
          EmbeddedMultiEnumTestEntity,
          allEntities,
        )
      )[0] as ConfigurableEnumFilter<EmbeddedMultiEnumTestEntity>;

      expect(enumFilter.options.filter((opt) => opt.isInvalid)).toEqual([]);
      const optionB = enumFilter.options.find((opt) => opt.key === typeB.id);
      expect(filter(allEntities, optionB)).toEqual([e1]);

      const emptyOption = enumFilter.options.find(
        (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
      );
      expect(filter(allEntities, emptyOption)).toEqual([e2]);
    });

    it("counts a record whose embedded list is null as not defined", async () => {
      @DatabaseEntity("EmbeddedNullListTestEntity")
      class EmbeddedNullListTestEntity extends Entity {}
      EmbeddedNullListTestEntity.schema.set("logEntries", {
        dataType: "schema-embed",
        isArray: true,
        label: "Log Entries",
        additional: {
          type: {
            dataType: "configurable-enum",
            label: "Type",
            additional: Note.schema.get("category").additional,
          },
        },
      });

      const withEntry = new EmbeddedNullListTestEntity();
      withEntry["logEntries"] = [{ type: defaultInteractionTypes[1] }];
      const withNull = new EmbeddedNullListTestEntity();
      withNull["logEntries"] = null;
      const allEntities = [withEntry, withNull];

      const enumFilter = (
        await service.generate(
          [{ id: "logEntries.type" }],
          EmbeddedNullListTestEntity,
          allEntities,
        )
      )[0] as ConfigurableEnumFilter<EmbeddedNullListTestEntity>;
      const emptyOption = enumFilter.options.find(
        (opt) => opt.key === EMPTY_FILTER_OPTION_KEY,
      );

      expect(filter(allEntities, emptyOption)).toEqual([withNull]);
    });

    describe("date range nested in an embedded array field", () => {
      @DatabaseEntity("EmbeddedPeriodTestEntity")
      class EmbeddedPeriodTestEntity extends Entity {}
      EmbeddedPeriodTestEntity.schema.set("logEntries", {
        dataType: "schema-embed",
        isArray: true,
        label: "Log Entries",
        additional: {
          period: { dataType: "date-range", label: "Period" },
        },
      });

      const day = (month: number, date: number) =>
        new Date(2026, month - 1, date);

      async function generatePeriodFilter(selectedOptionValues: string[]) {
        const dateFilter = (
          await service.generate(
            [{ id: "logEntries.period" }],
            EmbeddedPeriodTestEntity,
            [],
          )
        )[0] as DateFilter<EmbeddedPeriodTestEntity>;
        dateFilter.selectedOptionValues = selectedOptionValues;
        return filterService.getFilterPredicate(dateFilter.getFilter());
      }

      function entityWith(logEntries?: object[]) {
        const entity = new EmbeddedPeriodTestEntity();
        // like a loaded record, which has no key for a field without a value
        if (logEntries) {
          entity["logEntries"] = logEntries;
        }
        return entity;
      }

      it.each([
        [
          "the only entry overlaps",
          [{ period: { start: day(3, 12), end: day(3, 18) } }],
          true,
        ],
        [
          "an entry without an end date started before",
          [{ period: { start: day(3, 1) } }],
          true,
        ],
        [
          "a later entry overlaps",
          [
            { period: { start: day(1, 1), end: day(2, 1) } },
            { period: { start: day(3, 19), end: day(6, 1) } },
          ],
          true,
        ],
        [
          "one entry ends before, another starts after the dates",
          [
            { period: { start: day(1, 1), end: day(2, 1) } },
            { period: { start: day(5, 1), end: day(6, 1) } },
          ],
          false,
        ],
        ["the entry has no period", [{}], false],
        ["there are no entries", [], false],
      ])(
        "should match a record only if one of its entries overlaps the dates: %s",
        async (_, logEntries, expected) => {
          const matches = await generatePeriodFilter([
            "2026-03-10",
            "2026-03-20",
          ]);

          expect(matches(entityWith(logEntries))).toBe(expected);
        },
      );

      it.each([
        ["there are no entries", [], true],
        ["the field is not set", undefined, true],
        [
          "an entry has no period",
          [{ period: { start: day(3, 1) } }, {}],
          true,
        ],
        ["every entry has a period", [{ period: { start: day(3, 1) } }], false],
      ])(
        "should match 'no date defined' like the empty option of other filters on embedded fields: %s",
        async (_, logEntries, expected) => {
          const matches = await generatePeriodFilter([EMPTY_FILTER_OPTION_KEY]);

          expect(matches(entityWith(logEntries))).toBe(expected);
        },
      );

      it("should filter by the selection of a copy, as the filter component copies the filter on every change", async () => {
        const dateFilter = (
          await service.generate(
            [{ id: "logEntries.period" }],
            EmbeddedPeriodTestEntity,
            [],
          )
        )[0] as DateFilter<EmbeddedPeriodTestEntity>;
        dateFilter.selectedOptionValues = ["2026-03-10", "2026-03-20"];

        const copy = dateFilter.clone({
          selectedOptionValues: [EMPTY_FILTER_OPTION_KEY],
        });

        const matches = filterService.getFilterPredicate(copy.getFilter());
        expect(matches(entityWith([]))).toBe(true);
      });
    });

    it("should create a string filter for a property nested in a single (non-array) embedded object field, using a flat dot-path query", async () => {
      @DatabaseEntity("EmbeddedObjectTestEntity")
      class EmbeddedObjectTestEntity extends Entity {}
      EmbeddedObjectTestEntity.schema.set("contact", {
        dataType: "schema-embed",
        label: "Contact",
        additional: {
          phoneType: {
            dataType: "string",
            label: "Phone Type",
          },
        },
      });

      const e1 = new EmbeddedObjectTestEntity();
      e1["contact"] = { phoneType: "mobile" };
      const e2 = new EmbeddedObjectTestEntity();
      e2["contact"] = { phoneType: "landline" };
      const e3 = new EmbeddedObjectTestEntity(); // no contact at all
      const allEntities = [e1, e2, e3];

      const filterOptions = (
        await service.generate(
          [{ id: "contact.phoneType" }],
          EmbeddedObjectTestEntity,
          allEntities,
        )
      )[0] as StringFilter<EmbeddedObjectTestEntity>;

      expect(filterOptions).toBeInstanceOf(StringFilter);
      expect(filterOptions.label).toEqual("Contact -> Phone Type");

      filterOptions.selectedOptionValues = ["mobile"];
      expect(filterOptions.getFilter()).toEqual({
        "contact.phoneType": { $regex: "mobile", $options: "i" },
      });
      expect(
        filter(allEntities, {
          key: "x",
          label: "x",
          filter: filterOptions.getFilter(),
        }),
      ).toEqual([e1]);
    });
  });

  it("should build configurable-enum filters that match single and array values, independent of isArray (#4406)", async () => {
    // A plain equality selector (e.g. `{ tags: "A" }`) does not match an array
    // field in CouchDB's Mango `_find` (only client-side, ucast treats it as
    // "array contains"), while `$in` matches both shapes there. `isArray` can be
    // toggled in the admin UI while existing records keep their previous shape,
    // so both variants are always matched - like EntityFilter does.
    @DatabaseEntity("ArrayEnumFilterTestEntity")
    class ArrayEnumFilterTestEntity extends Entity {}
    ArrayEnumFilterTestEntity.schema.set("tags", {
      dataType: "configurable-enum",
      additional: "TestEnum",
      label: "Tags",
      isArray: true,
    });
    ArrayEnumFilterTestEntity.schema.set("category", {
      dataType: "configurable-enum",
      additional: "TestEnum",
      label: "Category",
    });

    vi.spyOn(
      TestBed.inject(FilterGeneratorService)["enumService"],
      "getEnumValues",
    ).mockReturnValue([{ id: "A", label: "A" }]);

    const expectedFilter = (field: string, id: string) => ({
      [field + ".id"]: { $in: [id] },
    });

    for (const field of ["tags", "category"]) {
      // only a multi-value field holds a list
      const holdsList = field === "tags";
      const asSingleValue = new ArrayEnumFilterTestEntity();
      asSingleValue[field] = { id: "A", label: "A" };
      const asArray = new ArrayEnumFilterTestEntity();
      asArray[field] = [
        { id: "A", label: "A" },
        { id: "B", label: "B" },
      ];
      const otherValue = new ArrayEnumFilterTestEntity();
      otherValue[field] = { id: "B", label: "B" };
      const invalidInArray = new ArrayEnumFilterTestEntity();
      invalidInArray[field] = [{ id: "INVALID", label: "INVALID" }];
      const data = holdsList
        ? [asSingleValue, asArray, otherValue, invalidInArray]
        : [asSingleValue, otherValue];

      const enumFilter = (
        await service.generate([{ id: field }], ArrayEnumFilterTestEntity, data)
      )[0] as ConfigurableEnumFilter<Entity>;

      const option = enumFilter.options.find((opt) => opt.key === "A");
      expect(option.filter).toEqual(expectedFilter(field, "A"));
      // matches values stored as single value as well as inside an array
      expect(
        data.filter(filterService.getFilterPredicate(option.filter)),
      ).toEqual(holdsList ? [asSingleValue, asArray] : [asSingleValue]);

      if (holdsList) {
        const invalidOption = enumFilter.options.find(
          (opt) => opt.key === "invalid:INVALID",
        );
        expect(invalidOption.filter).toEqual(expectedFilter(field, "INVALID"));
        expect(
          data.filter(filterService.getFilterPredicate(invalidOption.filter)),
        ).toEqual([invalidInArray]);
      }
    }
  });

  function filter<T extends Entity>(
    data: T[],
    option: FilterSelectionOption<T>,
  ): T[] {
    return data.filter(filterService.getFilterPredicate(option.filter));
  }

  function optionWithKey<T extends Entity>(
    selectable: ConfigurableEnumFilter<T>,
    key: string,
  ): FilterSelectionOption<T> {
    return selectable.options.find((option) => option.key === key);
  }

  function attendanceStatus(id: string) {
    return defaultAttendanceStatusTypes.find((status) => status.id === id);
  }

  function recordWithAttendance<E extends Entity>(
    type: EntityConstructor<E>,
    ...entries: AttendanceItem[]
  ): E {
    return Object.assign(new type(), { attendance: entries });
  }
});
