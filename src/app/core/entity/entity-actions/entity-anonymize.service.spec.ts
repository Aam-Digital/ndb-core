import { TestBed } from "@angular/core/testing";
import { EntityMapperService } from "../entity-mapper/entity-mapper.service";
import { Entity } from "../model/entity";
import { of } from "rxjs";
import { DatabaseEntity } from "../database-entity.decorator";
import { DatabaseField } from "../database-field.decorator";
import {
  mockEntityMapperProvider,
  MockEntityMapperService,
} from "../entity-mapper/mock-entity-mapper-service";
import {
  comparableEntityData,
  expectEntitiesToMatch,
} from "../../../utils/expect-entity-data.spec";
import { UpdateMetadata } from "../model/update-metadata";
import { FileService } from "../../../features/file/file.service";
import { CoreTestingModule } from "../../../utils/core-testing.module";
import { DefaultDatatype } from "../default-datatype/default.datatype";
import { FileDatatype } from "../../../features/file/file.datatype";
import { PhotoDatatype } from "../../../features/file/photo.datatype";
import moment from "moment";
import {
  allEntities,
  ENTITIES,
  EntityWithAnonRelations,
  expectAllUnchangedExcept,
} from "./cascading-entity-action.spec";
import { EntityAnonymizeService } from "./entity-anonymize.service";
import { PublicFormsService } from "app/features/public-form/public-forms.service";

describe("EntityAnonymizeService", () => {
  let service: EntityAnonymizeService;
  let entityMapper: MockEntityMapperService;
  let mockFileService: any;

  beforeEach(() => {
    mockFileService = {
      removeFile: vi.fn(),
    };
    mockFileService.removeFile.mockReturnValue(of(null));

    TestBed.configureTestingModule({
      imports: [CoreTestingModule],
      providers: [
        EntityAnonymizeService,
        ...mockEntityMapperProvider(allEntities.map((e) => e.copy())),
        { provide: FileService, useValue: mockFileService },
        { provide: DefaultDatatype, useClass: FileDatatype, multi: true },
        { provide: DefaultDatatype, useClass: PhotoDatatype, multi: true },
        { provide: PublicFormsService, useValue: {} },
      ],
    });

    service = TestBed.inject(EntityAnonymizeService);

    entityMapper = TestBed.inject(
      EntityMapperService,
    ) as MockEntityMapperService;
  });

  /*
   * ANONYMIZATION
   */
  @DatabaseEntity("AnonymizableEntity")
  class AnonymizableEntity extends Entity {
    static override hasPII = true;

    @DatabaseField()
    defaultField: string;

    @DatabaseField({
      anonymize: "retain-anonymized",
      dataType: "string",
    })
    retainAnonymizedText: string;

    @DatabaseField({ anonymize: "retain" })
    retainedField: string;

    @DatabaseField({
      anonymize: "retain-anonymized",
      dataType: "date-only",
      isArray: true,
    })
    retainAnonymizedDates: Date[];

    @DatabaseField({ dataType: "file" })
    file: string;

    @DatabaseField({ dataType: "photo" })
    photo: string;

    @DatabaseField({
      anonymize: "retain-anonymized",
      dataType: "entity",
      isArray: true,
    })
    referencesToRetainAnonymized: string[];

    static create(properties: Partial<AnonymizableEntity>) {
      return Object.assign(new AnonymizableEntity(), properties);
    }

    static expectAnonymized(
      entityId: string,
      expectedEntity: AnonymizableEntity,
      checkAllBaseProperties = false,
    ) {
      const actualResult = entityMapper
        .get(expectedEntity.getType(), entityId)
        .copy();

      if (!checkAllBaseProperties) {
        delete actualResult.inactive;
        delete actualResult.anonymized;
      }

      expect(comparableEntityData(actualResult, true)).toEqual(
        comparableEntityData(expectedEntity, true),
      );
    }
  }

  it("should anonymize and only keep properties marked to be retained, setting others to 'null'", async () => {
    const entity = new AnonymizableEntity();
    entity.defaultField = "test";
    entity.retainedField = "test";

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({ retainedField: "test", defaultField: null }),
    );
  });

  it("should anonymize and keep empty record without any fields", async () => {
    const entity = new AnonymizableEntity();

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({}),
    );
  });

  it("should anonymize and retain created and updated", async () => {
    const entityProperties = {
      created: new UpdateMetadata("CREATOR", new Date("2020-01-01")),
      updated: new UpdateMetadata("UPDATER", new Date("2020-01-02")),
    };
    const entity = AnonymizableEntity.create({
      defaultField: "test",
      ...entityProperties,
    });

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({
        inactive: true,
        anonymized: true,
        defaultField: null,
        ...entityProperties,
      }),
      true,
    );
  });

  it("should mark anonymized entities as inactive", async () => {
    const entity = new AnonymizableEntity();
    entity.defaultField = "test";

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({
        inactive: true,
        anonymized: true,
        defaultField: null,
      }),
      true,
    );
  });

  it("should anonymize array values recursively and use datatype implementation for 'retain-anonymized", async () => {
    const entity = new AnonymizableEntity();
    entity.retainAnonymizedDates = [
      moment("2023-09-25").toDate(),
      moment("2023-10-04").toDate(),
    ];

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({
        retainAnonymizedDates: [
          moment("2023-07-01").toDate(),
          moment("2023-07-01").toDate(),
        ],
      }),
    );
  });

  it("should remove entity references in an array field, as the datatype has no partial anonymization", async () => {
    const entity = new AnonymizableEntity();
    entity.referencesToRetainAnonymized = [
      "AnonymizableEntity:ref-1",
      "AnonymizableEntity:ref-2",
    ];

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({ referencesToRetainAnonymized: [] }),
    );
  });

  it("should partially anonymize string fields by keeping only the first character", async () => {
    const entity = new AnonymizableEntity();
    entity.retainAnonymizedText = "John";

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({
        retainAnonymizedText: "J",
      }),
    );
  });

  it("should anonymize file and photo values, actively deleting their attachments", async () => {
    const entity = new AnonymizableEntity();
    entity.file = "test-file.txt";
    entity.photo = "test-photo.jpg";

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({ file: null, photo: null }),
    );
    expect(mockFileService.removeFile).toHaveBeenCalledWith(entity, "file");
    expect(mockFileService.removeFile).toHaveBeenCalledWith(entity, "photo");
  });

  it("should not anonymize fields if Entity type is set to not have PII", async () => {
    AnonymizableEntity.hasPII = false;
    const entity = new AnonymizableEntity();
    // make sure the original entity is available initially (we expect it to remain unchanged)
    entityMapper.add(entity);
    entity.defaultField = "test";

    await service.anonymizeEntity(entity);

    AnonymizableEntity.expectAnonymized(
      entity.getId(),
      AnonymizableEntity.create({ defaultField: "test" }),
      true,
    );

    // reset actual state
    AnonymizableEntity.hasPII = true;
  });

  /*
      CASCADING ANONYMIZATION
     */
  function expectAnonymized(
    expectedToGetAnonymized: EntityWithAnonRelations[],
    entityMapper: MockEntityMapperService,
  ) {
    const actualEntitiesAfter = entityMapper.getAllData();

    for (const anonEntity of expectedToGetAnonymized) {
      const actualEntity = actualEntitiesAfter.find(
        (e) => e.getId() === anonEntity.getId(),
      );

      const expectedAnonymizedEntity = new EntityWithAnonRelations(
        anonEntity.getId(),
      );
      // copy over properties that are marked as `anonymize: "retain"`
      expectedAnonymizedEntity.refAggregate = anonEntity.refAggregate;
      expectedAnonymizedEntity.refComposite = anonEntity.refComposite;
      expectedAnonymizedEntity.inactive = true;
      expectedAnonymizedEntity.anonymized = true;

      for (const [k, v] of Object.entries(actualEntity)) {
        if (v === null) {
          expectedAnonymizedEntity[k] = null;
        }
      }

      expect(comparableEntityData(actualEntity)).toEqual(
        comparableEntityData(expectedAnonymizedEntity),
      );
    }

    expectAllUnchangedExcept(expectedToGetAnonymized, entityMapper);
  }

  it("should terminate the cascade on records referencing each other as 'composite'", async () => {
    const a = EntityWithAnonRelations.create("A");
    const b = EntityWithAnonRelations.create("B", {
      refComposite: [a.getId()],
    });
    a.refComposite = [b.getId()];
    await entityMapper.saveAll([a, b]);

    await service.anonymizeEntity(a);

    for (const id of [a.getId(), b.getId()]) {
      expect(
        entityMapper.get(EntityWithAnonRelations.ENTITY_TYPE, id).anonymized,
      ).toBe(true);
    }
  });

  it("should not anonymize an already anonymized entity again", async () => {
    const entity = EntityWithAnonRelations.create("already anonymized");
    entity.anonymized = true;
    await entityMapper.saveAll([entity]);
    vi.spyOn(entityMapper, "save");

    const result = await service.anonymizeEntity(entity);

    expect(entityMapper.save).not.toHaveBeenCalled();
    expect(result.originalEntitiesBeforeChange).toEqual([]);
  });

  it("should not cascade anonymize the related entity if the entity holding the reference is anonymized", async () => {
    // for direct references (e.g. x.referencesToRetainAnonymized --> recursively calls anonymize on referenced entities)
    //    see EntityDatatype & EntityArrayDatatype for unit tests

    await service.anonymizeEntity(ENTITIES.ReferencingSingleComposite);

    expectAnonymized([ENTITIES.ReferencingSingleComposite], entityMapper);
  });

  it("should cascade anonymize the 'composite'-type entity that references the entity user acts on", async () => {
    await service.anonymizeEntity(ENTITIES.ReferencedAsComposite);

    expectAnonymized(
      [ENTITIES.ReferencedAsComposite, ENTITIES.ReferencingSingleComposite],
      entityMapper,
    );
  });

  it("should not cascade anonymize the 'composite'-type entity that still references additional other entities but ask user", async () => {
    const result = await service.anonymizeEntity(
      ENTITIES.ReferencedAsOneOfMultipleComposites1,
    );

    expectAnonymized(
      [ENTITIES.ReferencedAsOneOfMultipleComposites1],
      entityMapper,
    );
    // warn user that there may be personal details in referencing entity which have not been deleted
    expectEntitiesToMatch(result.potentiallyRetainingPII, [
      ENTITIES.ReferencingTwoComposites,
    ]);
  });

  it("should cascade anonymize the 'composite'-type entity that references the entity user acts on even when another property holds other id (e.g. ChildSchoolRelation)", async () => {
    await service.anonymizeEntity(
      ENTITIES.ReferencingCompositeAndAggregate_refComposite,
    );

    expectAnonymized(
      [
        ENTITIES.ReferencingCompositeAndAggregate_refComposite,
        ENTITIES.ReferencingCompositeAndAggregate,
      ],
      entityMapper,
    );
  });

  it("should not cascade anonymize the 'aggregate'-type entity that only references the entity user acts on but ask user", async () => {
    const result = await service.anonymizeEntity(
      ENTITIES.ReferencingAggregate_ref,
    );

    expectAnonymized([ENTITIES.ReferencingAggregate_ref], entityMapper);
    // warn user that there may be personal details in referencing entity which have not been deleted
    expectEntitiesToMatch(result.potentiallyRetainingPII, [
      ENTITIES.ReferencingAggregate,
    ]);
  });

  it("should not cascade anonymize the 'aggregate'-type entity that still references additional other entities but ask user", async () => {
    const result = await service.anonymizeEntity(
      ENTITIES.ReferencingTwoAggregates_ref1,
    );

    expectAnonymized([ENTITIES.ReferencingTwoAggregates_ref1], entityMapper);
    // warn user that there may be personal details in referencing entity which have not been deleted
    expectEntitiesToMatch(result.potentiallyRetainingPII, [
      ENTITIES.ReferencingTwoAggregates,
    ]);
  });
});
