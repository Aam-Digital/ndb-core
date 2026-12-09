import { TestBed } from "@angular/core/testing";

import { ImportService, PartialImportError } from "./import.service";
import { PartialBulkWriteError } from "../database/database";
import { EntityMapperService } from "../entity/entity-mapper/entity-mapper.service";
import { Entity } from "../entity/model/entity";
import { ImportMetadata, ImportSettings } from "./import-metadata";
import { ColumnMapping } from "./column-mapping";
import { expectEntitiesToMatch } from "../../utils/expect-entity-data.spec";
import moment from "moment";
import { mockEntityMapperProvider } from "../entity/entity-mapper/mock-entity-mapper-service";
import { CoreTestingModule } from "../../utils/core-testing.module";
import {
  DatabaseEntity,
  EntityRegistry,
} from "../entity/database-entity.decorator";
import { DatabaseField } from "../entity/database-field.decorator";
import { EntityDatatype } from "../basic-datatypes/entity/entity.datatype";
import { TestEntity } from "../../utils/test-utils/TestEntity";
import { createEntityOfType } from "../demo-data/create-entity-of-type";
import { EntitySchemaService } from "../entity/schema/entity-schema.service";
import { Logging } from "../logging/logging.service";
import { AlertService } from "../alerts/alert.service";
import { ImportAdditionalService } from "./additional-actions/import-additional.service";
import { AutomatedFieldUpdateConfigService } from "../../features/inherited-field/automated-field-update/automated-field-update-config.service";
import { ImportExistingService } from "./update-existing/import-existing.service";
import { ConfigurableEnum } from "../basic-datatypes/configurable-enum/configurable-enum";
import { ConfigurableEnumService } from "../basic-datatypes/configurable-enum/configurable-enum.service";
import { ConfigurableEnumValue } from "../basic-datatypes/configurable-enum/configurable-enum.types";

const UNDO_TEST_ENUM = "import-undo-test";

@DatabaseEntity("ImportUndoTestEntity")
class ImportUndoTestEntity extends Entity {
  @DatabaseField() name: string;
  @DatabaseField({ dataType: "date" }) date: Date;
  @DatabaseField({ dataType: "configurable-enum", additional: UNDO_TEST_ENUM })
  category: ConfigurableEnumValue;
  @DatabaseField({
    dataType: "configurable-enum",
    additional: UNDO_TEST_ENUM,
    isArray: true,
  })
  categories: ConfigurableEnumValue[];
  @DatabaseField({
    dataType: EntityDatatype.dataType,
    isArray: true,
    additional: ["Note", "Todo"],
  })
  refs: string[];
}

/** The record in the format and with the types of values stored in the database (as JSON) */
function toDatabaseFormat(entity: Entity): Record<string, unknown> {
  return JSON.parse(
    JSON.stringify(
      TestBed.inject(EntitySchemaService).transformEntityToDatabaseFormat(
        entity,
      ),
    ),
  );
}

/** A new instance of the record, as it is loaded from the database */
function asLoadedFromDatabase<T extends Entity>(entity: T): T {
  return TestBed.inject(EntitySchemaService).loadDataIntoEntity(
    new (entity.getConstructor())(),
    toDatabaseFormat(entity),
  );
}

/**
 * Let the mocked entity mapper load records as the database does (as JSON),
 * while it keeps the saved instances as they are.
 */
function loadAsFromDatabase(entityMapper: EntityMapperService) {
  const load = entityMapper.load.bind(entityMapper);
  vi.spyOn(entityMapper, "load").mockImplementation(
    async (type: string, id: string) =>
      asLoadedFromDatabase(await load(type, id)),
  );
}

describe("ImportService", () => {
  let service: ImportService;

  let entityMapper: EntityMapperService;

  class ImportTestTarget extends Entity {
    @DatabaseField()
    name: string;
    @DatabaseField()
    counter: number;
    @DatabaseField()
    date: Date;
    @DatabaseField()
    text: string;
    @DatabaseField({
      dataType: EntityDatatype.dataType,
      isArray: true,
      additional: "Child",
    })
    entityRefs: string[];
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [CoreTestingModule],
      providers: [ImportService, ...mockEntityMapperProvider()],
    });
    service = TestBed.inject(ImportService);

    entityMapper = TestBed.inject(EntityMapperService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should execute import, saving entities and creating history record", async () => {
    const testEntities: Entity[] = [new Entity("1"), new Entity("2")];
    const testImportSettings: ImportSettings = {
      entityType: "Entity",
      columnMapping: undefined,
    };
    vi.spyOn(entityMapper, "saveAll");
    vi.spyOn(entityMapper, "save");

    await service.executeImport(testEntities, testImportSettings);

    expect(entityMapper.saveAll).toHaveBeenCalledWith(testEntities);

    expect(entityMapper.save).toHaveBeenCalledWith(
      expect.objectContaining({
        createdEntities: testEntities.map((e) => e.getId()),
        config: testImportSettings,
      } as Partial<ImportMetadata>),
    );
  });

  describe("reporting a save that stored only part of the records", () => {
    const partialImportSettings: ImportSettings = {
      entityType: "Entity",
      columnMapping: undefined,
    };
    const testEntities = () => [new Entity("1"), new Entity("2")];

    /** The result of a stored record, as the database reports it. */
    const stored = (id: string) => ({ ok: true, id, rev: "1-new" });

    it.each([
      [
        "the write stopped partway",
        (results: any[]) =>
          new PartialBulkWriteError(results, new Error("413")),
      ],
      [
        "individual records failed",
        (results: any[]) => [
          ...results,
          Object.assign(new Error("Document update conflict"), { status: 409 }),
        ],
      ],
    ])(
      "should record the stored records in the import history when %s",
      async (_invariant, rejectWith) => {
        const entities = testEntities();
        const rejection = rejectWith([stored("Entity:1")]);
        vi.spyOn(entityMapper, "saveAll").mockRejectedValue(rejection);
        vi.spyOn(entityMapper, "save");

        const error = await service
          .executeImport(entities, partialImportSettings)
          .catch((e) => e);

        expect(error).toBeInstanceOf(PartialImportError);
        expect(error.stage).toBe("records");
        expect(error.importedCount).toBe(1);
        expect(error.totalCount).toBe(2);
        // the partial import is recorded, so it can be reviewed and undone
        expect(entityMapper.save).toHaveBeenCalledWith(
          expect.objectContaining({
            createdEntities: ["Entity:1"],
          } as Partial<ImportMetadata>),
        );
        // the original failure stays reachable, so a conflict can still be told
        // apart from any other reason the import failed
        expect(error.cause).toBe(rejection);
      },
    );

    it("should report an ordinary failure when nothing was stored", async () => {
      const writeError = new Error("write rejected");
      vi.spyOn(entityMapper, "saveAll").mockRejectedValue(writeError);
      vi.spyOn(entityMapper, "save");

      const error = await service
        .executeImport(testEntities(), partialImportSettings)
        .catch((e) => e);

      expect(error).toBe(writeError);
      // nothing was written, so there is nothing to record or undo
      expect(entityMapper.save).not.toHaveBeenCalled();
    });

    it("should record all records in the import history when only the additional linking failed", async () => {
      const entities = testEntities();
      const linkingError = new Error("linking failed");
      vi.spyOn(entityMapper, "saveAll").mockResolvedValue([]);
      vi.spyOn(entityMapper, "save");
      vi.spyOn(
        TestBed.inject(ImportAdditionalService),
        "executeImport",
      ).mockRejectedValue(linkingError);

      const error = await service
        .executeImport(entities, partialImportSettings)
        .catch((e) => e);

      // the records are all stored at this point, so re-running the file would
      // duplicate them - the user has to be told and given a way to undo
      expect(error).toBeInstanceOf(PartialImportError);
      expect(error.stage).toBe("links");
      expect(error.importedCount).toBe(2);
      expect(error.totalCount).toBe(2);
      expect(entityMapper.save).toHaveBeenCalledWith(
        expect.objectContaining({
          createdEntities: ["Entity:1", "Entity:2"],
        } as Partial<ImportMetadata>),
      );
      expect(error.completedImport).toBeInstanceOf(ImportMetadata);
      expect(error.cause).toBe(linkingError);
    });

    it("should report a partial import without a history entry when the history could not be saved", async () => {
      vi.spyOn(entityMapper, "saveAll").mockRejectedValue(
        new PartialBulkWriteError([stored("Entity:1")], new Error("413")),
      );
      vi.spyOn(entityMapper, "save").mockRejectedValue(
        new Error("history rejected"),
      );

      const error = await service
        .executeImport(testEntities(), partialImportSettings)
        .catch((e) => e);

      // the records are still stored, so this must not be reported as a plain
      // failure - but there is no history entry to point the user to
      expect(error).toBeInstanceOf(PartialImportError);
      expect(error.completedImport).toBeUndefined();
    });
  });

  it("should transform raw data to mapped entities", async () => {
    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockImplementation(
      (entityType: string) =>
        entityType === "ImportTestTarget" ? ImportTestTarget : TestEntity,
    );

    const rawData: any[] = [
      { rawName: "John", rawCounter: "111" },
      { rawName: "Jane" },
      { rawName: "broken date", rawCounter: "foo" }, // number column; ("rawCounter") ignored
      { rawName: "with broken mapping column", brokenMapping: "foo" }, // column mapped to non-existing property ignored
      { rawName: "", onlyUnmappedColumn: "1" }, // only empty or unmapped columns => row skipped
      { rawName: "with zero", rawCounter: "0" }, // 0 value mapped
      { rawName: "custom mapping fn", rawDate: "30.01.2023" },
      {
        rawName: "no null",
        rawCounter: null,
        rawText: null,
        rawDate: null,
      },
      {
        rawName: "no undefined",
        rawCounter: undefined,
        rawText: undefined,
        rawDate: undefined,
      },
    ];
    const columnMapping: ColumnMapping[] = [
      { column: "rawName", propertyName: "name" },
      { column: "rawCounter", propertyName: "counter" },
      { column: "rawDate", propertyName: "date", additional: "DD.MM.YYYY" },
      { column: "brokenMapping", propertyName: "brokenMapping" },
      { column: "rawText", propertyName: "text" },
    ];

    const { entities: parsedEntities } =
      await service.transformRawDataToEntities(rawData, {
        entityType: "ImportTestTarget",
        columnMapping,
      });

    let expectedEntities: any[] = [
      { name: "John", counter: 111 },
      { name: "Jane" },
      { name: "broken date" },
      { name: "with broken mapping column" },
      { name: "with zero", counter: 0 },
      { name: "custom mapping fn", date: moment("2023-01-30").toDate() },
      { name: "no null" },
      { name: "no undefined" },
    ];

    expectEntitiesToMatch(
      parsedEntities,
      expectedEntities.map((e) => Object.assign(new ImportTestTarget(), e)),
      true,
    );
  });

  it("should map entity reference field with multiple columns mapped as identifiers", async () => {
    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockImplementation(
      (entityType: string) =>
        entityType === "ImportTestTarget" ? ImportTestTarget : TestEntity,
    );

    const ref = TestEntity.create({ name: "John", other: "match" });
    const ref2 = TestEntity.create({ name: "Jane", other: "match" });
    await entityMapper.saveAll([ref, ref2]);

    const rawData: any[] = [
      { text: "match 1", rawName: "John", rawOther: "match" },
      { text: "match 2", rawName: "Jane", rawOther: "match" },
      { text: "mismatching", rawName: "John", rawOther: "non-match" },
      { text: "incomplete matching", rawName: "John" }, // only match if all mapped identifiers match
    ];
    const columnMapping: ColumnMapping[] = [
      { column: "rawName", propertyName: "entityRefs", additional: "name" },
      { column: "rawOther", propertyName: "entityRefs", additional: "other" },
      { column: "text", propertyName: "text" },
    ];

    // Run
    const { entities: parsedEntities } =
      await service.transformRawDataToEntities(rawData, {
        entityType: "ImportTestTarget",
        columnMapping,
      });

    // Verify
    let expectedEntities: any[] = [
      { text: "match 1", entityRefs: [ref.getId()] },
      { text: "match 2", entityRefs: [ref2.getId()] },
      { text: "mismatching" },
      { text: "incomplete matching" },
    ];

    expectEntitiesToMatch(
      parsedEntities,
      expectedEntities.map((e) => Object.assign(new ImportTestTarget(), e)),
      true,
    );
  });

  describe("updating related records", () => {
    const settings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: undefined,
    };

    it("passes the imported records with their state before and the records changed by the additional actions to the value automation", async () => {
      const created = TestEntity.create({ name: "created" });
      const existing = TestEntity.create({ name: "old" });
      existing._rev = "1-existing";
      await entityMapper.save(existing);
      const updated = existing.copy();
      updated.name = "new";
      updated["_importUndo"] = {
        name: { previousValue: "old", importedValue: "new" },
      };
      const linkTarget = TestEntity.create({ name: "link target" });
      vi.spyOn(
        TestBed.inject(ImportAdditionalService),
        "executeImport",
      ).mockResolvedValue([{ entity: linkTarget, before: linkTarget.copy() }]);
      const applyRules = vi
        .spyOn(
          TestBed.inject(AutomatedFieldUpdateConfigService),
          "applyRulesToChanges",
        )
        .mockResolvedValue([]);

      await service.executeImport([created, updated], settings);

      expect(
        applyRules.mock.calls[0][0].map(({ entity, before }) => [
          entity.getId(),
          before.isNew,
          before["name"],
        ]),
      ).toEqual([
        [created.getId(), true, undefined],
        [existing.getId(), false, "old"],
        [linkTarget.getId(), true, "link target"],
      ]);
    });

    describe("as stored in the database", () => {
      beforeEach(async () => {
        loadAsFromDatabase(entityMapper);
        await entityMapper.save(
          new ConfigurableEnum(UNDO_TEST_ENUM, [
            { id: "A", label: "A" },
            { id: "B", label: "B" },
          ]),
        );
        await TestBed.inject(ConfigurableEnumService).preLoadEnums();
      });

      it.each([
        // field, value before the update, value after the update, value before the undo, expected value (database format, undefined for empty)
        ["name", "before", "updated", "updated", "before"],
        ["name", undefined, "updated", "updated", undefined],
        ["name", "before", "updated", "changed since", "changed since"],
        [
          "date",
          "2024-01-01T00:00:00.000Z",
          "2025-01-01T00:00:00.000Z",
          "2025-01-01T00:00:00.000Z",
          "2024-01-01T00:00:00.000Z",
        ],
        ["category", "A", "B", "B", "A"],
        ["category", undefined, "B", "B", undefined],
        ["category", "A", undefined, undefined, "A"],
        // e.g. a collected multi-select
        ["categories", ["A"], ["A", "B"], ["A", "B"], ["A"]],
        ["categories", undefined, ["A"], ["A"], undefined],
        ["categories", [], ["A"], ["A"], []],
        ["categories", ["A"], undefined, undefined, ["A"]],
        ["categories", ["A"], ["A", "B"], ["B"], ["B"]],
        [
          "refs",
          ["Note:1"],
          ["Note:1", "Note:2"],
          ["Note:1", "Note:2"],
          ["Note:1"],
        ],
        ["refs", undefined, ["Note:1"], ["Note:1"], undefined],
        ["refs", ["Note:1"], ["Note:1", "Note:2"], ["Note:3"], ["Note:3"]],
      ])(
        "reverts the %s of a related record from %j to %j on undo, unless it was changed since (%j → %j)",
        async (
          field,
          previousValue,
          updatedValue,
          valueBeforeUndo,
          expected,
        ) => {
          const related = new ImportUndoTestEntity();
          // an existing record (a new record has no previous values)
          related._rev = "1-related";
          related[field] = toEntityFormat(field, updatedValue);
          await entityMapper.save(related);
          const previous = related.copy();
          previous[field] = toEntityFormat(field, previousValue);
          vi.spyOn(
            TestBed.inject(AutomatedFieldUpdateConfigService),
            "applyRulesToChanges",
          ).mockResolvedValue([asLoadedFromDatabase(previous)]);
          const importMeta = await service.executeImport(
            [TestEntity.create({ name: "imported" })],
            settings,
          );

          related[field] = toEntityFormat(field, valueBeforeUndo);
          await entityMapper.save(related);
          await service.undoImport(
            await entityMapper.load(ImportMetadata, importMeta.getId()),
          );

          const reverted = await entityMapper.load(
            ImportUndoTestEntity,
            related.getId(),
          );
          expect(toDatabaseFormat(reverted)[field]).toEqual(expected);
        },
      );

      function toEntityFormat(field: string, value: unknown): unknown {
        return value === undefined
          ? undefined
          : TestBed.inject(EntitySchemaService).valueToEntityFormat(
              value,
              ImportUndoTestEntity.schema.get(field),
            );
      }
    });

    it("completes the import if the undo data of the related records cannot be saved", async () => {
      const related = TestEntity.create({ name: "updated" });
      await entityMapper.save(related);
      const previous = related.copy();
      previous.name = "before";
      vi.spyOn(
        TestBed.inject(AutomatedFieldUpdateConfigService),
        "applyRulesToChanges",
      ).mockResolvedValue([previous]);
      const save = entityMapper.save.bind(entityMapper);
      // the first save of the history works, adding the related records to it fails
      vi.spyOn(entityMapper, "save")
        .mockImplementationOnce(save)
        .mockRejectedValueOnce(new Error("write failed"));
      vi.spyOn(Logging, "warn").mockImplementation(() => undefined);

      const importMeta = await service.executeImport(
        [TestEntity.create({ name: "imported" })],
        settings,
      );

      await expect(
        entityMapper.load(ImportMetadata, importMeta.getId()),
      ).resolves.toBeDefined();
    });

    it("keeps the import undoable while the user decides about the related records", async () => {
      let historyDuringDialog: ImportMetadata[];
      vi.spyOn(
        TestBed.inject(AutomatedFieldUpdateConfigService),
        "applyRulesToChanges",
      ).mockImplementation(async () => {
        // e.g. the tab is closed while the dialog is open
        historyDuringDialog = await entityMapper.loadType(ImportMetadata);
        return [];
      });

      await service.executeImport(
        [TestEntity.create({ name: "imported" })],
        settings,
      );

      expect(historyDuringDialog).toHaveLength(1);
    });

    it("finishes the undo if an updated record or the target of a link action was deleted since", async () => {
      const importMeta = new ImportMetadata();
      importMeta.config = settings;
      importMeta.createdEntities = [];
      importMeta.updatedEntities = [
        {
          id: `${TestEntity.ENTITY_TYPE}:deleted`,
          importDataChanges: {
            name: { previousValue: "old", importedValue: "new" },
          },
        },
      ];
      await entityMapper.save(importMeta);
      vi.spyOn(
        TestBed.inject(ImportAdditionalService),
        "undoImport",
      ).mockRejectedValue({ status: 404 });

      await service.undoImport(importMeta);

      await expect(
        entityMapper.load(ImportMetadata, importMeta.getId()),
      ).rejects.toBeDefined();
    });

    it("keeps the import undoable, without a warning, if a related record was deleted right after the update", async () => {
      // e.g. deleted by a sync
      const notLoadable = TestEntity.create({ name: "before" });
      const warn = vi.spyOn(Logging, "warn");
      vi.spyOn(
        TestBed.inject(AutomatedFieldUpdateConfigService),
        "applyRulesToChanges",
      ).mockResolvedValue([notLoadable]);

      const importMeta = await service.executeImport(
        [TestEntity.create({ name: "imported" })],
        settings,
      );

      expect(importMeta.updatedRelatedEntities).toEqual([]);
      expect(warn).not.toHaveBeenCalled();
      await expect(
        entityMapper.load(ImportMetadata, importMeta.getId()),
      ).resolves.toBeDefined();
    });

    it.each([
      ["finishes the undo if a related record was deleted since", 404, true],
      [
        "tells the user and keeps the import for another undo if a related record could not be reverted",
        409,
        false,
      ],
    ])("%s", async (_, status, undone) => {
      vi.spyOn(
        TestBed.inject(AutomatedFieldUpdateConfigService),
        "applyRulesToChanges",
      ).mockResolvedValue([]);
      const importMeta = await service.executeImport(
        [TestEntity.create({ name: "imported" })],
        settings,
      );
      importMeta.updatedRelatedEntities = [
        { id: `${TestEntity.ENTITY_TYPE}:related`, importDataChanges: {} },
      ];
      vi.spyOn(
        TestBed.inject(ImportExistingService),
        "revertChanges",
      ).mockRejectedValue({ status });

      const addDanger = vi.spyOn(TestBed.inject(AlertService), "addDanger");

      await service.undoImport(importMeta);

      expect(addDanger).toHaveBeenCalledTimes(undone ? 0 : 1);
      expect(
        await entityMapper
          .load(ImportMetadata, importMeta.getId())
          .then(() => true)
          .catch(() => false),
      ).toBe(!undone);
    });

    it("tells the user and keeps the import for another undo if a created record could not be removed", async () => {
      const created = new TestEntity("created");
      const importMeta = new ImportMetadata();
      importMeta.config = settings;
      importMeta.createdEntities = [created.getId()];
      await entityMapper.saveAll([created, importMeta]);
      // e.g. the user may not delete it
      vi.spyOn(entityMapper, "remove").mockRejectedValueOnce({ status: 403 });
      const addDanger = vi.spyOn(TestBed.inject(AlertService), "addDanger");

      await service.undoImport(importMeta);

      expect(addDanger).toHaveBeenCalledTimes(1);
      await expect(
        entityMapper.load(ImportMetadata, importMeta.getId()),
      ).resolves.toBeDefined();
    });
  });

  it("should allow to remove entities with undo", async () => {
    const importMeta = new ImportMetadata();
    importMeta.config = {
      entityType: "Child",
      columnMapping: undefined,
    };
    importMeta.createdEntities = ["Child:1", "Child:2"];
    const children = ["1", "2", "3"].map((id) =>
      createEntityOfType("Child", id),
    );
    await entityMapper.saveAll([...children, importMeta]);

    await service.undoImport(importMeta);

    await expect(entityMapper.load("Child", "1")).rejects.toThrow();
    await expect(entityMapper.load("Child", "2")).rejects.toThrow();
    await expect(entityMapper.load("Child", "3")).resolves.toMatchObject({
      _id: "Child:3",
    });
    await expect(
      entityMapper.load(ImportMetadata, importMeta.getId()),
    ).rejects.toThrow();
  });

  it("should not fail undo if some entities have already been removed", async () => {
    const importMeta = new ImportMetadata();
    importMeta.config = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: undefined,
    };
    importMeta.createdEntities = [
      TestEntity.ENTITY_TYPE + ":1",
      TestEntity.ENTITY_TYPE + ":2",
    ];
    const children = ["1", "2", "3"].map((id) => new TestEntity(id));
    await entityMapper.saveAll([...children, importMeta]);

    await entityMapper.remove(children[1]);

    await service.undoImport(importMeta);

    await expect(
      entityMapper.load(TestEntity.ENTITY_TYPE, "1"),
    ).rejects.toThrow();
    await expect(
      entityMapper.load(TestEntity.ENTITY_TYPE, "2"),
    ).rejects.toThrow();
    await expect(
      entityMapper.load(TestEntity.ENTITY_TYPE, "3"),
    ).resolves.toMatchObject({ _id: `${TestEntity.ENTITY_TYPE}:3` });
  });

  it("should parse array fields from comma-separated values", async () => {
    class ArrayImportTestEntity extends Entity {
      @DatabaseField()
      name: string;
      @DatabaseField({ isArray: true })
      items: string[];
    }

    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockReturnValue(
      ArrayImportTestEntity,
    );

    const schemaService = TestBed.inject(EntitySchemaService);
    const mockDatatype = schemaService.getDatatypeOrDefault("string");
    const importMapFunctionSpy = vi.spyOn(mockDatatype, "importMapFunction");

    const rawData: any[] = [
      { name: "json array", items: '["one", "two"]' },
      { name: "comma-separated values", items: "two, three" },
      { name: "single value", items: "two" },
      { name: "empty string", items: "" },
      { name: "invalid json", items: '["broken"' },
    ];
    const columnMapping: ColumnMapping[] = [
      { column: "name", propertyName: "name" },
      { column: "items", propertyName: "items" },
    ];

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, {
        entityType: "ArrayImportTestEntity",
        columnMapping,
      })
    ).entities as ArrayImportTestEntity[];

    expect(importMapFunctionSpy).toHaveBeenCalled();

    expect(parsedEntities.length).toBe(5);
    expect(parsedEntities[0].items).toEqual(["one", "two"]);
    expect(parsedEntities[1].items).toEqual(["two", "three"]);
    expect(parsedEntities[2].items).toEqual(["two"]);
    expect(parsedEntities[3].items).toBeUndefined();
    expect(parsedEntities[4].items).toEqual(['["broken"']); // invalid JSON treated as single string value
  });

  it("should parse array fields using configured separator", async () => {
    class ArrayImportTestEntity extends Entity {
      @DatabaseField()
      name: string;
      @DatabaseField({ isArray: true })
      items: string[];
    }

    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockReturnValue(
      ArrayImportTestEntity,
    );

    const rawData: any[] = [
      { name: "semicolon-separated", items: "one; two; three" },
      { name: "mixed separators", items: "one, with comma; two" },
    ];
    const columnMapping: ColumnMapping[] = [
      { column: "name", propertyName: "name" },
      { column: "items", propertyName: "items" },
    ];

    // Test with semicolon separator
    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, {
        entityType: "ArrayImportTestEntity",
        columnMapping,
        additionalSettings: { multiValueSeparator: ";" },
      })
    ).entities as ArrayImportTestEntity[];

    expect(parsedEntities.length).toBe(2);
    expect(parsedEntities[0].items).toEqual(["one", "two", "three"]);
    expect(parsedEntities[1].items).toEqual(["one, with comma", "two"]);

    // Test with comma separator (same raw data, different expectations)
    const parsedEntitiesComma = (
      await service.transformRawDataToEntities(rawData, {
        entityType: "ArrayImportTestEntity",
        columnMapping,
        additionalSettings: { multiValueSeparator: "," },
      })
    ).entities as ArrayImportTestEntity[];

    expect(parsedEntitiesComma.length).toBe(2);
    expect(parsedEntitiesComma[0].items).toEqual(["one; two; three"]);
    expect(parsedEntitiesComma[1].items).toEqual(["one", "with comma; two"]);
  });

  it("should filter duplicate values in array fields", async () => {
    class ArrayImportTestEntity extends Entity {
      @DatabaseField()
      name: string;
      @DatabaseField({ isArray: true })
      items: string[];
    }

    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockReturnValue(
      ArrayImportTestEntity,
    );

    const rawData: any[] = [
      { name: "with duplicates", items: "a, b, a, c, b" },
      { name: "json with duplicates", items: '["x", "y", "x"]' },
    ];
    const columnMapping: ColumnMapping[] = [
      { column: "name", propertyName: "name" },
      { column: "items", propertyName: "items" },
    ];

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, {
        entityType: "ArrayImportTestEntity",
        columnMapping,
      })
    ).entities as ArrayImportTestEntity[];

    expect(parsedEntities.length).toBe(2);
    expect(parsedEntities[0].items).toEqual(["a", "b", "c"]);
    expect(parsedEntities[1].items).toEqual(["x", "y"]);
  });

  it("should trim leading/trailing whitespace from string values during import by default", async () => {
    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockReturnValue(
      ImportTestTarget,
    );

    const rawData: any[] = [{ rawName: "  John  ", rawText: "  hello  " }];
    const columnMapping: ColumnMapping[] = [
      { column: "rawName", propertyName: "name" },
      { column: "rawText", propertyName: "text" },
    ];

    const { entities } = await service.transformRawDataToEntities(rawData, {
      entityType: "ImportTestTarget",
      columnMapping,
    });

    expect((entities[0] as ImportTestTarget).name).toBe("John");
    expect((entities[0] as ImportTestTarget).text).toBe("hello");
  });

  it("should not trim string values when trimValues is false", async () => {
    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockReturnValue(
      ImportTestTarget,
    );

    const rawData: any[] = [{ rawName: "  John  " }];
    const columnMapping: ColumnMapping[] = [
      { column: "rawName", propertyName: "name" },
    ];

    const { entities } = await service.transformRawDataToEntities(rawData, {
      entityType: "ImportTestTarget",
      columnMapping,
      additionalSettings: { trimValues: false },
    });

    expect((entities[0] as ImportTestTarget).name).toBe("  John  ");
  });

  it("should gracefully skip cell when importMapFunction throws an error", async () => {
    vi.spyOn(TestBed.inject(EntityRegistry), "get").mockReturnValue(
      ImportTestTarget,
    );

    const schemaService = TestBed.inject(EntitySchemaService);
    const mockDatatype = schemaService.getDatatypeOrDefault("string");
    let callCount = 0;
    vi.spyOn(mockDatatype, "importMapFunction").mockImplementation(
      async (val: any) => {
        callCount++;
        if (val === "fail") {
          throw new Error("lookup failed");
        }
        return val;
      },
    );
    vi.spyOn(Logging, "warn");

    const rawData: any[] = [
      { rawName: "fail", rawText: "ok value" },
      { rawName: "good", rawText: "another value" },
    ];
    const columnMapping: ColumnMapping[] = [
      { column: "rawName", propertyName: "name" },
      { column: "rawText", propertyName: "text" },
    ];

    const result = await service.transformRawDataToEntities(rawData, {
      entityType: "ImportTestTarget",
      columnMapping,
    });

    // First row: "fail" in name throws, so name is skipped; text is still parsed
    expect(result.entities.length).toBe(2);
    expect(result.entities[0]["name"]).toBeUndefined();
    expect(result.entities[0]["text"]).toBe("ok value");

    // Second row: both fields parsed normally
    expect(result.entities[1]["name"]).toBe("good");
    expect(result.entities[1]["text"]).toBe("another value");

    expect(result.errors.length).toBe(1);
    expect(result.errors[0].column).toBe("rawName");
    expect(result.errors[0].propertyName).toBe("name");
    expect(result.errors[0].rowIndex).toBe(0);
  });
});
