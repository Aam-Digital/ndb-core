import { TestBed } from "@angular/core/testing";

import { ImportService } from "../import.service";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { CoreTestingModule } from "../../../utils/core-testing.module";
import { Entity } from "../../entity/model/entity";
import { ImportSettings } from "../import-metadata";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { expectEntitiesToBeInDatabase } from "../../../utils/expect-entity-data.spec";
import { DateWithAge } from "../../basic-datatypes/date-with-age/dateWithAge";
import { genders } from "../../../child-dev-project/children/model/genders";
import { ImportExistingService } from "./import-existing.service";
import { DatabaseEntity } from "../../entity/database-entity.decorator";
import { DatabaseField } from "../../entity/database-field.decorator";

@DatabaseEntity("ImportMatchTestEntity")
class ImportMatchTestEntity extends Entity {
  static override readonly ENTITY_TYPE = "ImportMatchTestEntity";

  @DatabaseField({ label: "Last name" })
  lastName: string;

  @DatabaseField({ label: "Registered at", dataType: "date" })
  registeredAt: Date;

  @DatabaseField({ label: "Tags", isArray: true })
  tags: string[];
}

describe("ImportExistingService", () => {
  let service: ImportService;

  let entityMapper: EntityMapperService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [CoreTestingModule],
      providers: [ImportService],
    });
    service = TestBed.inject(ImportService);

    entityMapper = TestBed.inject(EntityMapperService);
  });

  it("should use existing records to be updated, if matchExistingByFields are given", async () => {
    const existingRecords: Entity[] = [
      TestEntity.create({
        name: "A",
        other: "old value",
        category: genders[1],
        ref: "existing_link",
        _rev: "A1",
      }),
      TestEntity.create({
        name: "B",
        _rev: "B1",
      }),
      TestEntity.create({
        name: "C",
        category: genders[2],
        _rev: "C1",
      }),
      TestEntity.create({ name: "X", _rev: "X1" }),
    ];
    await entityMapper.saveAll(existingRecords);

    const rawData: any[] = [
      {
        d: "match existing",
        rawName: "A",
        category: "M1",
        other: "new value",
      },
      {
        d: "match part, mismatch part",
        rawName: "A2",
        category: "M1",
      },
      { d: "match part", rawName: "B", category: "O1" },
      { d: "match part", rawName: "C" },
      { d: "not matching", rawName: "XXX" },
    ];
    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [
        { column: "rawName", propertyName: "name" },
        {
          column: "category",
          propertyName: "category",
          additional: {
            values: {
              M1: genders[1].id,
              M2: genders[2].id,
              O1: "O1",
            },
          },
        },
        { column: "other", propertyName: "other" },
      ],
      importExisting: { matchExistingByFields: ["name", "category"] },
    };

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, importSettings)
    ).entities;

    let expectedEntities: any[] = [
      {
        _rev: existingRecords[0]["_rev"], // matched by name AND category (both have values)
        _id: existingRecords[0]["_id"],
        name: "A",
        category: genders[1].id,
        other: "new value", // updated
        ref: "existing_link", // not touched from existing entity
      },
      {
        _id: expect.any(String), // not matched
        name: "A2",
        category: genders[1].id,
      },
      {
        _id: expect.any(String), // not matched (existing B has no category, so can't match)
        name: "B",
        category: "O1",
      },
      {
        _id: expect.any(String), // not matched (import row C has no category, so can't match)
        name: "C",
      },
      {
        _id: expect.any(String), // not matched
        name: "XXX",
      },
    ];

    expect(parsedEntities.length).toBe(expectedEntities.length);
    parsedEntities
      .filter((e) => e["category"])
      .forEach((e: Entity) => {
        e["category"] = e["category"].id;
      });
    for (const expected of expectedEntities) {
      expect(parsedEntities).toEqual(
        expect.arrayContaining([expect.objectContaining(expected)]),
      );
    }
  });

  it("should not delete records during undo if they were updated during import and existed before", async () => {
    const oldGender = genders[1];
    const overwrittenGender = genders[2];
    const existingEntity = TestEntity.create({
      name: "Existing",
      other: "old value",
      category: oldGender,
      dateOfBirth: new DateWithAge("2000-01-01"),
      _rev: "rev-1", // simulate already existing entity
    });
    const unrelatedEntity = TestEntity.create({ name: "Unrelated" });
    await entityMapper.saveAll([existingEntity, unrelatedEntity]);

    const dataToImport = [
      {
        name: existingEntity.name,
        other: "overwritten value",
        category: overwrittenGender.id,
      },
      { name: "New Created Entity" },
    ];
    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [
        { column: "name", propertyName: "name" },
        { column: "other", propertyName: "other" },
        {
          column: "category",
          propertyName: "category",
          additional: {
            values: { [overwrittenGender.id]: overwrittenGender.id },
          },
        },
        { column: "dateOfBirth", propertyName: "dateOfBirth" },
      ],
      importExisting: { matchExistingByFields: ["name"] },
    };

    const entitiesToImport = (
      await service.transformRawDataToEntities(dataToImport, importSettings)
    ).entities;
    const importMetadata = await service.executeImport(
      entitiesToImport,
      importSettings,
    );

    // simulate this being stored in an actual DB (to test some comparison by reference issues)
    importMetadata.updatedEntities = JSON.parse(
      JSON.stringify(importMetadata.updatedEntities),
    );

    await service.undoImport(importMetadata);

    await expectEntitiesToBeInDatabase(
      [
        unrelatedEntity,
        TestEntity.create({
          name: "Existing",
          other: "old value",
          category: oldGender,
          dateOfBirth: existingEntity.dateOfBirth,
        }),
      ],
      true,
      true,
    );
  });

  it.each<{
    field: keyof ImportMatchTestEntity;
    existing: unknown;
    cell: string;
    additional?: string;
    /** as stored by a version that saved an empty value as `[null]` */
    legacyUndoData?: unknown;
  }>([
    { field: "tags", existing: ["a"], cell: "b" },
    { field: "tags", existing: undefined, cell: "b" },
    { field: "tags", existing: [], cell: "b" },
    { field: "tags", existing: undefined, cell: "b", legacyUndoData: [null] },
    {
      field: "registeredAt",
      existing: new Date(2024, 0, 15),
      cell: "2025-02-01",
      additional: "YYYY-MM-DD",
    },
  ])(
    "should restore the $field of an updated record as before the import ($existing), also when the history is loaded from the database",
    async ({ field, existing, cell, additional, legacyUndoData }) => {
      const record = Object.assign(new ImportMatchTestEntity(), {
        lastName: "Smith",
        [field]: existing,
        _rev: "1-existing",
      });
      await entityMapper.save(record);
      const importSettings: ImportSettings = {
        entityType: ImportMatchTestEntity.ENTITY_TYPE,
        columnMapping: [
          { column: "lastName", propertyName: "lastName" },
          { column: field, propertyName: field, additional },
        ],
        importExisting: { matchExistingByFields: ["lastName"] },
      };
      const [updated] = (
        await service.transformRawDataToEntities(
          [{ lastName: "Smith", [field]: cell }],
          importSettings,
        )
      ).entities;
      const stateBefore = TestBed.inject(
        ImportExistingService,
      ).getStateBeforeImport(updated);
      expect(JSON.stringify(stateBefore[field])).toEqual(
        JSON.stringify(existing),
      );

      const importMetadata = await service.executeImport(
        [updated],
        importSettings,
      );
      // as stored in the database
      importMetadata.updatedEntities = JSON.parse(
        JSON.stringify(importMetadata.updatedEntities),
      );
      if (legacyUndoData) {
        importMetadata.updatedEntities[0].importDataChanges[
          field
        ].previousValue = legacyUndoData;
      }
      await service.undoImport(importMetadata);

      const reverted = await entityMapper.load(
        ImportMatchTestEntity,
        record.getId(),
      );
      // the legacy `[null]` restores the field as empty
      expect(reverted[field]).toEqual(legacyUndoData ? [] : existing);
    },
  );

  it("should ignore fields where both imported and existing values are empty when matching", async () => {
    // Setup: Create existing records with various combinations of empty and non-empty fields
    const existingRecords: Entity[] = [
      TestEntity.create({
        name: "Person A",
        other: "", // empty field
        category: genders[1],
        _rev: "A1",
      }),
      TestEntity.create({
        name: "Person B",
        other: "some value",
        category: undefined, // empty field
        _rev: "B1",
      }),
      TestEntity.create({
        name: "Person C",
        other: null, // empty field
        category: null, // empty field
        _rev: "C1",
      }),
    ];
    await entityMapper.saveAll(existingRecords);

    // Import data with corresponding empty fields
    const rawData: any[] = [
      {
        // Should match Person A: name + category match, both "other" fields are empty (should be ignored)
        rawName: "Person A",
        category: "M1",
        other: "", // empty - should be ignored for matching
      },
      {
        // Should match Person B: name + other match, both "category" fields are empty (should be ignored)
        rawName: "Person B",
        other: "some value",
        category: "", // empty - should be ignored for matching
      },
      {
        // Should match Person C: name matches, both "other" and "category" are empty (should be ignored)
        rawName: "Person C",
        other: null,
        category: undefined,
      },
      {
        // Should NOT match: name doesn't exist
        rawName: "Person D",
        other: "",
        category: "",
      },
    ];

    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [
        { column: "rawName", propertyName: "name" },
        {
          column: "category",
          propertyName: "category",
          additional: {
            values: {
              M1: genders[1].id,
            },
          },
        },
        { column: "other", propertyName: "other" },
      ],
      importExisting: { matchExistingByFields: ["name", "category", "other"] },
    };

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, importSettings)
    ).entities;

    // Verify matches
    const expectedEntities: any[] = [
      {
        _id: existingRecords[0]["_id"], // matched Person A
        _rev: existingRecords[0]["_rev"],
        name: "Person A",
        category: genders[1].id,
        // Note: other becomes undefined after import transformation (empty string → undefined)
      },
      {
        _id: existingRecords[1]["_id"], // matched Person B
        _rev: existingRecords[1]["_rev"],
        name: "Person B",
        other: "some value",
      },
      {
        _id: existingRecords[2]["_id"], // matched Person C
        _rev: existingRecords[2]["_rev"],
        name: "Person C",
        // Note: both other and category become undefined after import transformation
      },
      {
        _id: expect.any(String), // not matched - new entity
        name: "Person D",
        // Note: empty strings become undefined after import transformation
      },
    ];

    expect(parsedEntities.length).toBe(expectedEntities.length);
    parsedEntities
      .filter((e) => e["category"])
      .forEach((e: Entity) => {
        e["category"] = e["category"].id;
      });
    for (const expected of expectedEntities) {
      expect(parsedEntities).toEqual(
        expect.arrayContaining([expect.objectContaining(expected)]),
      );
    }
  });

  it("should not match when all matching fields are empty in both imported and existing entity", async () => {
    // Edge case: if ALL matching fields are empty on both sides, don't match
    // (we require at least one non-empty field to actually match)
    const existingRecords: Entity[] = [
      TestEntity.create({
        name: "Person E",
        other: "",
        category: undefined,
        _rev: "E1",
      }),
    ];
    await entityMapper.saveAll(existingRecords);

    const rawData: any[] = [
      {
        // Should NOT match: all matching fields are empty
        rawName: "Person E",
        other: "",
        category: "",
      },
    ];

    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [
        { column: "rawName", propertyName: "name" },
        { column: "category", propertyName: "category" },
        { column: "other", propertyName: "other" },
      ],
      importExisting: { matchExistingByFields: ["other", "category"] }, // only empty fields
    };

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, importSettings)
    ).entities;

    // Should be a new entity since all matching fields were empty
    expect(parsedEntities.length).toBe(1);
    expect(parsedEntities[0].getId()).not.toBe(existingRecords[0].getId());
    expect(parsedEntities[0]._rev).toBeUndefined();
  });

  it("should not return match if multiple existing entities match", async () => {
    // Setup: Create multiple existing records that would match the same import row
    const existingRecords: Entity[] = [
      TestEntity.create({
        name: "Duplicate",
        other: "M1",
      }),
      TestEntity.create({
        name: "Duplicate",
        other: "M2",
      }),
      TestEntity.create({
        name: "Unique",
        other: "M3",
      }),
    ];
    await entityMapper.saveAll(existingRecords);

    const rawData: any[] = [
      {
        // Should NOT match: multiple existing entities have same name
        rawName: "Duplicate",
      },
      {
        // Should match: only one existing entity matches
        rawName: "Unique",
      },
    ];

    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [
        { column: "rawName", propertyName: "name" },
        { column: "other", propertyName: "other" },
      ],
      importExisting: { matchExistingByFields: ["name"] },
    };

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, importSettings)
    ).entities;

    expect(parsedEntities.length).toBe(2);

    // First entity should be new (no match due to duplicates)
    const duplicateResult = parsedEntities.find(
      (e) => e["name"] === "Duplicate",
    );
    expect(duplicateResult._rev).toBeUndefined();
    expect(duplicateResult.getId()).not.toBe(existingRecords[0].getId());
    expect(duplicateResult.getId()).not.toBe(existingRecords[1].getId());
    expect(
      duplicateResult[ImportExistingService.MULTIPLE_MATCHING_ENTITIES_KEY],
    ).toEqual([existingRecords[0].getId(), existingRecords[1].getId()]);

    // Second entity should match the unique existing record
    const uniqueResult = parsedEntities.find((e) => e["name"] === "Unique");
    expect(uniqueResult._rev).toBe(existingRecords[2]["_rev"]);
    expect(uniqueResult.getId()).toBe(existingRecords[2].getId());
  });

  it("should match existing records case-insensitively by name field", async () => {
    // Setup: Create existing records with specific names
    const existingRecords: Entity[] = [
      TestEntity.create({
        name: "John Doe",
        _rev: "A1",
      }),
      TestEntity.create({
        name: "jane smith",
        _rev: "B1",
      }),
    ];
    await entityMapper.saveAll(existingRecords);

    // Import data with different case variations
    const rawData: any[] = [
      {
        rawName: "john doe", // lowercase
      },
      {
        rawName: "JANE SMITH", // uppercase
      },
      {
        rawName: "JoHn DoE", // mixed case
      },
    ];

    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [{ column: "rawName", propertyName: "name" }],
      importExisting: { matchExistingByFields: ["name"] },
    };

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, importSettings)
    ).entities;

    expect(parsedEntities.length).toBe(3);

    // All three should match existing records (case-insensitive)
    expect(parsedEntities[0]._rev).toBe(existingRecords[0]["_rev"]);
    expect(parsedEntities[0].getId()).toBe(existingRecords[0].getId());

    expect(parsedEntities[1]._rev).toBe(existingRecords[1]["_rev"]);
    expect(parsedEntities[1].getId()).toBe(existingRecords[1].getId());

    expect(parsedEntities[2]._rev).toBe(existingRecords[0]["_rev"]);
    expect(parsedEntities[2].getId()).toBe(existingRecords[0].getId());
  });

  it("should not match existing records with different casing when strictMatching is enabled", async () => {
    // Setup: Create existing records with specific names
    const existingRecords: Entity[] = [
      TestEntity.create({
        name: "John Doe",
        _rev: "A1",
      }),
    ];
    await entityMapper.saveAll(existingRecords);

    // Import data with different case variations
    const rawData: any[] = [
      {
        rawName: "john doe", // lowercase - should NOT match with strictMatching
      },
      {
        rawName: "John Doe", // exact match - should match
      },
    ];

    const importSettings: ImportSettings = {
      entityType: TestEntity.ENTITY_TYPE,
      columnMapping: [{ column: "rawName", propertyName: "name" }],
      importExisting: { matchExistingByFields: ["name"], strictMatching: true },
    };

    const parsedEntities = (
      await service.transformRawDataToEntities(rawData, importSettings)
    ).entities;

    expect(parsedEntities.length).toBe(2);

    // First entity should NOT match (different casing with strict matching)
    expect(parsedEntities[0]._rev).toBeUndefined();
    expect(parsedEntities[0].getId()).not.toBe(existingRecords[0].getId());

    // Second entity should match (exact casing)
    expect(parsedEntities[1]._rev).toBe(existingRecords[0]["_rev"]);
    expect(parsedEntities[1].getId()).toBe(existingRecords[0].getId());
  });

  it.each<{
    case: string;
    existing: Partial<ImportMatchTestEntity>[];
    row: any;
    columnMapping: ImportSettings["columnMapping"];
    matchExistingByFields: string[];
  }>([
    {
      case: "a text value that has surrounding whitespace in the database",
      existing: [{ lastName: "Smith " }],
      row: { lastName: "Smith" },
      columnMapping: [{ column: "lastName", propertyName: "lastName" }],
      matchExistingByFields: ["lastName"],
    },
    {
      case: "a date (with time) field, among records sharing the other field",
      existing: [
        { lastName: "Smith", registeredAt: new Date(2024, 0, 15) },
        { lastName: "Smith", registeredAt: new Date(2023, 5, 1) },
      ],
      row: { lastName: "Smith", registeredAt: "2024-01-15" },
      columnMapping: [
        { column: "lastName", propertyName: "lastName" },
        {
          column: "registeredAt",
          propertyName: "registeredAt",
          additional: "YYYY-MM-DD",
        },
      ],
      matchExistingByFields: ["lastName", "registeredAt"],
    },
    {
      case: "an array field, among records sharing the other field",
      existing: [
        { lastName: "Smith", tags: ["a", "b"] },
        { lastName: "Smith", tags: ["c"] },
      ],
      row: { lastName: "Smith", tags: "a,b" },
      columnMapping: [
        { column: "lastName", propertyName: "lastName" },
        { column: "tags", propertyName: "tags" },
      ],
      matchExistingByFields: ["lastName", "tags"],
    },
  ])(
    "should match the existing record by $case",
    async ({ existing, row, columnMapping, matchExistingByFields }) => {
      const existingRecords = existing.map((data) =>
        Object.assign(new ImportMatchTestEntity(), data),
      );
      await entityMapper.saveAll(existingRecords);

      const [result] = (
        await service.transformRawDataToEntities([row], {
          entityType: ImportMatchTestEntity.ENTITY_TYPE,
          columnMapping,
          importExisting: { matchExistingByFields },
        })
      ).entities;

      expect(
        result[ImportExistingService.MULTIPLE_MATCHING_ENTITIES_KEY],
      ).toBeUndefined();
      expect(result.getId()).toBe(existingRecords[0].getId());
    },
  );
});
