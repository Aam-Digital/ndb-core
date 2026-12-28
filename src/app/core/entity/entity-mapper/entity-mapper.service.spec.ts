import { EntityMapperService } from "./entity-mapper.service";
import { Entity } from "../model/entity";
import { TestBed, waitForAsync } from "@angular/core/testing";
import { PouchDatabase } from "../../database/pouchdb/pouch-database";
import {
  DatabaseEntity,
  EntityRegistry,
  entityRegistry,
} from "../database-entity.decorator";
import { CoreTestingModule } from "../../../utils/core-testing.module";
import { CurrentUserSubject } from "../../session/current-user-subject";
import { TEST_USER } from "../../user/demo-user-generator.service";
import { MemoryPouchDatabase } from "../../database/pouchdb/memory-pouch-database";
import { DatabaseResolverService } from "../../database/database-resolver.service";
import { SyncStateSubject } from "app/core/session/session-type";
import { DatabaseFactoryService } from "../../database/database-factory.service";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { firstValueFrom, filter, NEVER } from "rxjs";
import { EntityAbility } from "../../permissions/ability/entity-ability";
import { EntityPermissionError } from "./entity-permission-error";
import { createEmbeddedEntity } from "../model/embedded-entity";
import { EntitySchemaService } from "../schema/entity-schema.service";
import type { Mock } from "vitest";
import { UpdateMetadata } from "../model/update-metadata";

describe("EntityMapperService", () => {
  let entityMapper: EntityMapperService;
  let testDatabase: PouchDatabase;

  const existingEntity = {
    _id: "Entity:existing-entity",
    label: "entity from database",
  };

  const existingEntity2 = {
    _id: "Entity:existing-entity2",
    label: "entity 2 from database",
  };

  beforeEach(waitForAsync(() => {
    const syncStateSubject = new SyncStateSubject();
    let dbFactory = {
      createDatabase: vi.fn(),
    };
    dbFactory.createDatabase.mockImplementation((dbName) => {
      const db = new MemoryPouchDatabase(dbName, syncStateSubject);
      db.init();
      return db;
    });

    TestBed.configureTestingModule({
      imports: [CoreTestingModule],
      providers: [
        DatabaseResolverService,
        { provide: DatabaseFactoryService, useValue: dbFactory },
        CurrentUserSubject,
        EntityMapperService,
      ],
    });
    entityMapper = TestBed.inject(EntityMapperService);

    testDatabase = TestBed.inject(
      DatabaseResolverService,
    ).getDatabase() as MemoryPouchDatabase;

    return Promise.all([
      testDatabase.put(existingEntity),
      testDatabase.put(existingEntity2),
    ]);
  }));

  afterEach(async () => {
    await testDatabase.destroy();
  });

  function expectEntity(actualEntity, expectedEntity) {
    expect(actualEntity.getId()).toBe(expectedEntity._id);
    expect(actualEntity).toBeInstanceOf(Entity);
  }

  it("reconstructs an entity instance from a raw database doc", () => {
    const rawDoc = { _id: "TestEntity:test-1", name: "test label" };
    const entity = entityMapper.entityFromRawDoc(rawDoc);
    expect(entity).toBeInstanceOf(TestEntity);
    expect(entity.getId()).toBe("TestEntity:test-1");
  });

  it("loads existing entity", async () => {
    const loadedEntity = await entityMapper.load<Entity>(
      Entity,
      existingEntity._id,
    );
    expectEntity(loadedEntity, existingEntity);
  });

  it("load multiple entities", async () => {
    const loadedEntities = await entityMapper.loadType<Entity>(Entity);
    expect(loadedEntities).toHaveLength(2);

    const entity1 = loadedEntities[0];
    const entity2 = loadedEntities[1];

    expectEntity(entity1, existingEntity);
    expectEntity(entity2, existingEntity2);
  });

  it("rejects promise when loading nonexistent entity", async () => {
    return entityMapper.load<Entity>(Entity, "nonexistent_id").catch((err) => {
      expect(err, '"not found" error not defined').toBeDefined();
    });
  });

  it("returns empty array when loading non existing entity type ", async () => {
    class TempTestEntity extends Entity {
      static override ENTITY_TYPE = "TestEntity";
    }

    const result = await entityMapper.loadType<TempTestEntity>(TempTestEntity);
    expect(result).toHaveLength(0);
  });

  it("saves new entity and loads it", async () => {
    const entity = new Entity("test1");

    await entityMapper.save(entity);
    const loadedEntity = await entityMapper.load(Entity, entity.getId());
    expectEntity(loadedEntity, entity);
  });

  it("rejects promise when saving new entity with existing entityId", async () => {
    const duplicateEntity = new Entity(existingEntity._id);

    await entityMapper
      .save<Entity>(duplicateEntity)
      .then(() => {
        throw new Error("unexpectedly succeeded to overwrite existing entity");
      })
      .catch(function (error) {
        expect(error).toBeDefined();
      });
  });

  it("saves new version of existing entity", async () => {
    const loadedEntity = await entityMapper.load(Entity, existingEntity._id);
    expect(loadedEntity.getId()).toEqual(existingEntity._id);

    await entityMapper.save<Entity>(loadedEntity);
  });

  it("removes existing entity", async () => {
    const loadedEntity = await entityMapper.load(Entity, existingEntity._id);
    await entityMapper.remove<Entity>(loadedEntity);

    await expect(
      entityMapper.load(Entity, existingEntity._id),
    ).rejects.toThrow();
  });

  it("rejects promise removing nonexistent entity", () => {
    const nonexistingEntity = new Entity("nonexistent-entity");

    return entityMapper
      .remove<Entity>(nonexistingEntity)
      .then(() => fail("unexpectedly resolved promise"))
      .catch((error) => {
        expect(error).toBeDefined();
      });
  });

  it("loads entity for id given with and without prefix", async () => {
    const testId = "t1";
    const testEntity = new Entity(testId);
    await entityMapper.save(testEntity);

    const loadedByShortId = await entityMapper.load(
      Entity,
      testEntity.getId(true),
    );
    expect(loadedByShortId).toBeDefined();
    expect(loadedByShortId.getId().startsWith(Entity.ENTITY_TYPE)).toBe(true);

    const loadedByFullId = await entityMapper.load(
      Entity,
      loadedByShortId.getId(),
    );
    expect(loadedByFullId.getId()).toBe(loadedByShortId.getId());
    expect(loadedByFullId._rev).toBe(loadedByShortId._rev);
  });

  it("publishes when an existing entity is created, updated and deleted", async () => {
    // use TestEntity to avoid catching updates of the existing Entity entities from beforeEach
    const testId = "TestEntity:test-update-event";
    const testEntity = new TestEntity(testId);

    let updatePromise = firstValueFrom(entityMapper.receiveUpdates(TestEntity));
    await entityMapper.save(testEntity);
    expect(await updatePromise).toEqual({
      type: "new",
      entity: expect.objectContaining({ _id: testId }),
    });

    let existing = await entityMapper.load<TestEntity>(TestEntity, testId);
    existing.name = "updated name";
    updatePromise = firstValueFrom(entityMapper.receiveUpdates(TestEntity));
    await entityMapper.save(existing);
    expect(await updatePromise).toEqual({
      type: "update",
      entity: expect.objectContaining({ _id: testId }),
    });

    existing = await entityMapper.load<TestEntity>(TestEntity, testId);
    updatePromise = firstValueFrom(entityMapper.receiveUpdates(TestEntity));
    await entityMapper.remove(existing);
    expect(await updatePromise).toEqual({
      type: "remove",
      entity: expect.objectContaining({ _id: testId }),
    });
  });

  it("marks the update of an entity that was only purged from the local database", async () => {
    const testId = "TestEntity:test-purge-event";
    await entityMapper.save(new TestEntity(testId));
    // the memory adapter does not support purging
    (testDatabase.getPouchDB() as any).purge = vi.fn().mockResolvedValue({});
    const updatePromise = firstValueFrom(
      entityMapper
        .receiveUpdates(TestEntity)
        .pipe(filter(({ type }) => type === "remove")),
    );

    await testDatabase.purge(testId);

    expect(await updatePromise).toEqual({
      type: "remove",
      entity: expect.objectContaining({ _id: testId }),
      purged: true,
    });
  });

  it("correctly behaves when en empty array is given to the saveAll function", async () => {
    const result = await entityMapper.saveAll([]);
    expect(result).toHaveLength(0);
  });

  it("correctly saves an array of heterogeneous entities", async () => {
    const result = await entityMapper.saveAll([
      new MockEntityA("1"),
      new MockEntityA("10"),
      new MockEntityA("42"),
    ]);
    expect(result).toEqual([
      expect.objectContaining({
        ok: true,
        id: "EntityA:1",
      }),
      expect.objectContaining({
        ok: true,
        id: "EntityA:10",
      }),
      expect.objectContaining({
        ok: true,
        id: "EntityA:42",
      }),
    ]);
  });

  it("correctly saves an array of homogeneous entities", async () => {
    const result = await entityMapper.saveAll([
      new MockEntityA("1"),
      new MockEntityB("10"),
      new MockEntityA("42"),
    ]);
    expect(result).toEqual([
      expect.objectContaining({
        ok: true,
        id: "EntityA:1",
      }),
      expect.objectContaining({
        ok: true,
        id: "EntityB:10",
      }),
      expect.objectContaining({
        ok: true,
        id: "EntityA:42",
      }),
    ]);
  });

  it.each<[string, (results: any[]) => Promise<any[]>]>([
    [
      "has no result",
      async (results) => results.filter((r) => r.id !== "EntityA:2"),
    ],
    [
      "was refused",
      (results) =>
        Promise.reject(
          results.map((r) =>
            r.id === "EntityA:2" ? { id: r.id, error: "forbidden" } : r,
          ),
        ),
    ],
  ])(
    "takes over the stored revisions by id when one document %s",
    async (_case, respond) => {
      const entities = ["1", "2", "3"].map((id) => new MockEntityA(id));
      vi.spyOn(testDatabase, "putAll").mockImplementation((docs) =>
        respond(docs.map((d) => ({ ok: true, id: d._id, rev: `2-${d._id}` }))),
      );

      await entityMapper.saveAll(entities).catch(() => undefined);

      expect(entities.map((e) => e._rev)).toEqual([
        "2-EntityA:1",
        undefined,
        "2-EntityA:3",
      ]);
    },
  );

  it("sets the entityCreated property on save if it is a new entity & entityUpdated on subsequent saves", async () => {
    vi.useFakeTimers();
    const currentUser = new Entity(TEST_USER);
    TestBed.inject(CurrentUserSubject).next(currentUser);
    const id = "test_created";
    const entity = new Entity(id);

    const mockTime1 = 1;
    vi.setSystemTime(new Date(mockTime1));
    await entityMapper.save(entity);
    const createdEntity = await entityMapper.load(Entity, id);

    expect(createdEntity.created?.at.getTime()).toEqual(mockTime1);
    expect(createdEntity.created?.by).toEqual(currentUser.getId());
    expect(createdEntity.updated?.at.getTime()).toEqual(mockTime1);
    expect(createdEntity.updated?.by).toEqual(currentUser.getId());

    const mockTime2 = mockTime1 + 1;
    vi.setSystemTime(new Date(mockTime2));
    await entityMapper.save<Entity>(createdEntity);
    const updatedEntity = await entityMapper.load<Entity>(Entity, id);

    expect(updatedEntity.created?.at.getTime()).toEqual(mockTime1);
    expect(updatedEntity.updated?.at.getTime()).toEqual(mockTime2);

    vi.useRealTimers();
  });

  it("keeps explicit created.by value for anonymous creation", async () => {
    const id = "anonymous_public_form_created";
    const entity = new Entity(id);
    entity.created = new UpdateMetadata("PublicForm:form-id");

    await entityMapper.save(entity);
    const savedEntity = await entityMapper.load(Entity, id);

    expect(savedEntity.created?.by).toBe("PublicForm:form-id");
    expect(savedEntity.updated?.by).toBe("PublicForm:form-id");
  });

  @DatabaseEntity("EntityA")
  class MockEntityA extends Entity {}

  @DatabaseEntity("EntityB")
  class MockEntityB extends Entity {}
});

describe("EntityMapperService permission checks", () => {
  let entityMapper: EntityMapperService;
  let mockAbility: {
    can: Mock;
    initialized: boolean;
  };
  let mockDbResolver: {
    getDatabase: Mock;
  };

  beforeEach(() => {
    mockAbility = {
      can: vi.fn().mockName("EntityAbility.can"),
      initialized: true,
    };
    mockAbility.can.mockReturnValue(true);
    mockAbility.initialized = true;

    const mockDb = {
      put: vi.fn().mockName("put").mockResolvedValue({ ok: true, rev: "1-x" }),
      putAll: vi
        .fn()
        .mockName("putAll")
        .mockResolvedValue([{ ok: true, rev: "1-x" }]),
      remove: vi.fn().mockName("remove").mockResolvedValue({ ok: true }),
    };
    mockDbResolver = {
      getDatabase: vi.fn().mockName("DatabaseResolverService.getDatabase"),
    };
    mockDbResolver.getDatabase.mockReturnValue(mockDb);

    TestBed.configureTestingModule({
      providers: [
        EntityMapperService,
        EntitySchemaService,
        { provide: EntityRegistry, useValue: entityRegistry },
        { provide: DatabaseResolverService, useValue: mockDbResolver },
        { provide: EntityAbility, useValue: mockAbility },
        CurrentUserSubject,
      ],
    });
    entityMapper = TestBed.inject(EntityMapperService);
  });

  it("should throw EntityPermissionError when saving a new entity without create permission", async () => {
    mockAbility.can.mockReturnValue(false);
    const entity = new Entity("test-no-create");

    await expect(entityMapper.save(entity)).rejects.toBeInstanceOf(
      EntityPermissionError,
    );
    expect(mockAbility.can).toHaveBeenCalledWith(
      "create",
      entity,
      undefined,
      true,
    );
  });

  it("should throw EntityPermissionError when saving an existing entity without update permission", async () => {
    mockAbility.can.mockImplementation((action: string) => action !== "update");
    const entity = new Entity("test-no-update");
    // simulate existing entity (not new)
    entity._rev = "1-abc";

    await expect(entityMapper.save(entity)).rejects.toBeInstanceOf(
      EntityPermissionError,
    );
    expect(mockAbility.can).toHaveBeenCalledWith(
      "update",
      entity,
      undefined,
      true,
    );
  });

  it("should throw EntityPermissionError in saveAll when any entity lacks permission", async () => {
    const allowed = new Entity("allowed");
    const denied = new Entity("denied");
    mockAbility.can.mockImplementation(
      (_action: string, e: Entity) => e !== denied,
    );

    await expect(
      entityMapper.saveAll([allowed, denied]),
    ).rejects.toBeInstanceOf(EntityPermissionError);
  });

  it("never saves an embedded entry on its own, only as part of its record", async () => {
    const entry = createEmbeddedEntity(new Map(), {
      record: new Entity("record"),
      field: "documents",
      existing: true,
    });

    await expect(entityMapper.save(entry)).rejects.toThrow(
      "cannot be saved on its own",
    );
    await expect(entityMapper.saveAll([entry])).rejects.toThrow(
      "cannot be saved on its own",
    );
    expect(mockDbResolver.getDatabase).not.toHaveBeenCalled();
  });

  it("should throw EntityPermissionError when removing an entity without delete permission", async () => {
    mockAbility.can.mockImplementation((action: string) => action !== "delete");
    const entity = new Entity("test-no-delete");
    entity._rev = "1-abc";

    await expect(entityMapper.remove(entity)).rejects.toBeInstanceOf(
      EntityPermissionError,
    );
    expect(mockAbility.can).toHaveBeenCalledWith(
      "delete",
      entity,
      undefined,
      true,
    );
  });
});

describe("EntityMapperService with conditional permission rules", () => {
  const USER_ID = "User:me";
  let entityMapper: EntityMapperService;
  let ability: EntityAbility;
  let mockDb: { put: Mock; putAll: Mock };

  beforeEach(() => {
    mockDb = {
      put: vi.fn().mockResolvedValue({ ok: true, rev: "1-x" }),
      putAll: vi.fn().mockResolvedValue([{ ok: true, rev: "1-x" }]),
    };
    const currentUser = new CurrentUserSubject();
    currentUser.next(new Entity("me"));
    vi.spyOn(currentUser.value, "getId").mockReturnValue(USER_ID);

    TestBed.configureTestingModule({
      imports: [CoreTestingModule],
      providers: [
        EntityMapperService,
        EntityAbility,
        {
          provide: DatabaseResolverService,
          useValue: { getDatabase: () => mockDb, changesFeed: NEVER },
        },
        { provide: CurrentUserSubject, useValue: currentUser },
      ],
    });
    entityMapper = TestBed.inject(EntityMapperService);
    ability = TestBed.inject(EntityAbility);
    ability.initialized = true;
  });

  function setRule(conditions: any) {
    ability.update([{ subject: "TestEntity", action: "manage", conditions }]);
  }

  it.each([
    { scenario: "matching", ref: USER_ID, saved: true },
    { scenario: "other", ref: "User:other", saved: false },
    { scenario: "missing", ref: undefined, saved: false },
  ])(
    "only creates a record that meets the rule conditions: $scenario value",
    async ({ ref, saved }) => {
      setRule({ ref: USER_ID });
      const entity = TestEntity.create({ ref });

      const results = await Promise.allSettled([
        entityMapper.save(entity),
        entityMapper.saveAll([TestEntity.create({ ref })]),
      ]);

      const expected = saved ? "fulfilled" : "rejected";
      expect(results.map((r) => r.status)).toEqual([expected, expected]);
      expect(mockDb.put).toHaveBeenCalledTimes(saved ? 1 : 0);
      expect(mockDb.putAll).toHaveBeenCalledTimes(saved ? 1 : 0);
    },
  );

  it("creates a record under a rule on its creator, which is only set while saving", async () => {
    setRule({ "created.by": USER_ID });

    await entityMapper.save(TestEntity.create("own"));
    await entityMapper.saveAll([TestEntity.create("own 2")]);

    expect(mockDb.put).toHaveBeenCalledOnce();
    expect(mockDb.putAll).toHaveBeenCalledOnce();
  });
});
