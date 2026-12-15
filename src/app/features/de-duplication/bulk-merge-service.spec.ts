import { TestBed } from "@angular/core/testing";
import { BulkMergeService } from "./bulk-merge-service";
import { CoreTestingModule } from "app/utils/core-testing.module";
import { EntityMapperService } from "app/core/entity/entity-mapper/entity-mapper.service";
import {
  mockEntityMapperProvider,
  MockEntityMapperService,
} from "app/core/entity/entity-mapper/mock-entity-mapper-service";
import { TestEntity } from "app/utils/test-utils/TestEntity";
import { expectEntitiesToBeInDatabase } from "app/utils/expect-entity-data.spec";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { DatabaseEntity } from "app/core/entity/database-entity.decorator";
import { Entity } from "app/core/entity/model/entity";
import { DatabaseField } from "app/core/entity/database-field.decorator";
import { AttendanceItem } from "app/features/attendance/model/attendance-item";
import { Note } from "app/child-dev-project/notes/model/note";
import {
  addLegacyNoteFieldsToSchema,
  removeLegacyNoteFieldsFromSchema,
} from "app/child-dev-project/notes/deprecated/legacy-note-link-fields.testing";
import { createEntityOfType } from "app/core/demo-data/create-entity-of-type";
import { UserAdminService } from "app/core/user/user-admin-service/user-admin.service";
import { MatDialog } from "@angular/material/dialog";
import { of, throwError } from "rxjs";
import { ConfirmationDialogService } from "app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import type { Mock } from "vitest";
import {
  mockConfirmationDialog,
  mockMatDialog,
} from "#src/app/utils/test-utils/dialog-mocks";
import { AutomatedFieldUpdateConfigService } from "app/features/inherited-field/automated-field-update/automated-field-update-config.service";

@DatabaseEntity("TestEntityWithAccounts")
class TestEntityWithAccounts extends Entity {
  static override readonly enableUserAccounts = true;
}

@DatabaseEntity("EntityWithMergedRelations")
class EntityWithMergedRelations extends Entity {
  @DatabaseField({
    dataType: "entity",
    additional: TestEntity.ENTITY_TYPE,
  })
  singleRelated;
  @DatabaseField({
    dataType: "entity",
    additional: ["Child", TestEntity.ENTITY_TYPE],
    isArray: true,
  })
  multiRelated;
}

@DatabaseEntity("EntityWithAttendance")
class EntityWithAttendance extends Entity {
  @DatabaseField({
    dataType: "entity",
    additional: TestEntity.ENTITY_TYPE,
    isArray: true,
  })
  participants: string[] = [];

  @DatabaseField({
    dataType: "attendance",
    isArray: true,
    additional: {
      participant: { dataType: "entity", additional: [TestEntity.ENTITY_TYPE] },
    },
  })
  attendance: AttendanceItem[] = [];
}

describe("BulkMergeService", () => {
  let service: BulkMergeService;

  let entityMapper: MockEntityMapperService;
  let mockUserAdminService: {
    getUser: Mock;
    deleteUser: Mock;
    updateUser: Mock;
  };
  let matDialog: { open: Mock };
  let confirmationDialog: { getConfirmation: Mock };
  let automatedFieldUpdate: { applyRulesToChanges: Mock };

  let recordA: TestEntity;
  let recordB: TestEntity;

  beforeEach(() => {
    mockUserAdminService = {
      getUser: vi.fn().mockReturnValue(throwError(() => ({ status: 404 }))),
      deleteUser: vi.fn().mockReturnValue(of({ userDeleted: true })),
      updateUser: vi.fn().mockReturnValue(of({ userUpdated: true })),
    };
    matDialog = mockMatDialog();
    confirmationDialog = mockConfirmationDialog();
    automatedFieldUpdate = { applyRulesToChanges: vi.fn() };

    TestBed.configureTestingModule({
      imports: [CoreTestingModule, NoopAnimationsModule],
      providers: [
        ...mockEntityMapperProvider(),
        { provide: UserAdminService, useValue: mockUserAdminService },
        { provide: MatDialog, useValue: matDialog },
        {
          provide: ConfirmationDialogService,
          useValue: confirmationDialog,
        },
        {
          provide: AutomatedFieldUpdateConfigService,
          useValue: automatedFieldUpdate,
        },
      ],
    });

    service = TestBed.inject(BulkMergeService);
    entityMapper = TestBed.inject(
      EntityMapperService,
    ) as MockEntityMapperService;

    recordA = TestEntity.create({ name: "A" });
    recordB = TestEntity.create({ name: "B" });
    entityMapper.addAll([recordA, recordB]);
  });

  it("should show an error dialog and return false when executeAction is called with != 2 entities", async () => {
    const result = await service.executeAction([recordA]);
    expect(confirmationDialog.getConfirmation).toHaveBeenCalled();
    expect(result).toBe(false);
  });

  it("should return false when merge dialog is closed without confirming", async () => {
    matDialog.open.mockReturnValue({ afterClosed: () => of(undefined) });
    const result = await service.showMergeDialog(
      [recordA, recordB],
      TestEntity,
    );
    expect(result).toBe(false);
  });

  it("should open dialog with no reordering when no accounts exist", async () => {
    await service.showMergeDialog([recordA, recordB], TestEntity);
    const dialogData = matDialog.open.mock.calls[0][1].data;
    expect(dialogData.entitiesToMerge[0].getId()).toBe(recordA.getId());
  });

  it("passes the kept, the re-linked and the removed record with their state before the merge to the value automation", async () => {
    const related = new EntityWithMergedRelations();
    related.singleRelated = recordB.getId();
    await entityMapper.save(related);
    const mergedEntity = Object.assign(recordA.copy(), { name: "A1" });
    matDialog.open.mockReturnValue({
      afterClosed: () => of({ mergedEntity, entityAccounts: [] }),
    });

    await service.showMergeDialog([recordA, recordB], TestEntity);

    const changes = automatedFieldUpdate.applyRulesToChanges.mock.calls[0][0];
    expect(
      changes.map(({ entity, before, removed }) => [
        entity.getId(),
        before === entity ? "same" : before.getId(),
        removed ?? false,
      ]),
    ).toEqual([
      [recordA.getId(), recordA.getId(), false],
      [related.getId(), related.getId(), false],
      [recordB.getId(), "same", true],
    ]);
    expect([changes[0].before.name, changes[0].entity.name]).toEqual([
      "A",
      "A1",
    ]);
    expect([
      changes[1].before.singleRelated,
      changes[1].entity.singleRelated,
    ]).toEqual([recordB.getId(), recordA.getId()]);
  });

  it("lists the kept record once with its state before the merge, also if it linked to the discarded record", async () => {
    recordA.ref = recordB.getId();
    const mergedEntity = Object.assign(recordA.copy(), { name: "A1" });

    const changes = await service.executeMerge(mergedEntity, [
      recordA,
      recordB,
    ]);

    const keptChanges = changes.filter(
      ({ entity }) => entity.getId() === recordA.getId(),
    );
    expect(keptChanges).toHaveLength(1);
    const { before, entity } = keptChanges[0] as {
      before: TestEntity;
      entity: TestEntity;
    };
    expect([before.ref, entity.ref]).toEqual([
      recordB.getId(),
      recordA.getId(),
    ]);
  });

  it("should update record_A and delete record_B when merge is confirmed", async () => {
    //const mergedEntity = TestEntity.create({ name: "A1" });
    // or more realistically only update one of the existing records:
    const mergedEntity = TestEntity.create({ ...recordA, name: "A1" });

    await service.executeMerge(mergedEntity, [recordA, recordB]);

    await expectEntitiesToBeInDatabase([mergedEntity], false, true);
  });

  it("should update IDs in singleRelated entities of recordB into recordA after merging", async () => {
    const relatedEntity = new EntityWithMergedRelations();
    relatedEntity.singleRelated = recordB.getId();
    await entityMapper.save(relatedEntity);

    const mergedEntity = TestEntity.create({ ...recordA, name: "A1" });

    await service.executeMerge(mergedEntity, [recordA, recordB]);

    const updatedRelatedEntity = entityMapper.get(
      EntityWithMergedRelations.ENTITY_TYPE,
      relatedEntity.getId(),
    ) as EntityWithMergedRelations;

    expect(updatedRelatedEntity.singleRelated).toEqual(recordA.getId());
  });

  it("should update IDs in multiRelated entities of recordB into recordA without duplicating recordA's ID", async () => {
    const relatedEntity = new EntityWithMergedRelations();
    relatedEntity.multiRelated = [recordA.getId(), recordB.getId()];
    await entityMapper.save(relatedEntity);

    const mergedEntity = TestEntity.create({ ...recordA, name: "A1" });

    await service.executeMerge(mergedEntity, [recordA, recordB]);

    const updatedRelatedEntity = entityMapper.get(
      EntityWithMergedRelations.ENTITY_TYPE,
      relatedEntity.getId(),
    ) as EntityWithMergedRelations;

    expect(updatedRelatedEntity.multiRelated).toEqual([recordA.getId()]);
    expect(updatedRelatedEntity.multiRelated).not.toContain(recordB.getId());
  });

  it("moves the links to the discarded record in every field of a related record", async () => {
    const relatedEntity = new EntityWithMergedRelations();
    relatedEntity.singleRelated = recordB.getId();
    relatedEntity.multiRelated = [recordB.getId()];
    await entityMapper.save(relatedEntity);

    await service.executeMerge(recordA.copy(), [recordA, recordB]);

    const updatedRelatedEntity = entityMapper.get(
      EntityWithMergedRelations.ENTITY_TYPE,
      relatedEntity.getId(),
    ) as EntityWithMergedRelations;
    expect(updatedRelatedEntity.singleRelated).toEqual(recordA.getId());
    expect(updatedRelatedEntity.multiRelated).toEqual([recordA.getId()]);
  });

  it("should update the legacy Note childrenAttendance when merging Child entities", async () => {
    // legacy fields that are only defined in the config of systems still using them
    addLegacyNoteFieldsToSchema();

    try {
      const child1 = createEntityOfType("Child", "child1");
      const child2 = createEntityOfType("Child", "child2");

      const note1 = new Note("note1");
      note1["children"] = [child1.getId()];

      const note2 = new Note("note2");
      note2["children"] = [child2.getId()];

      const attendance = new AttendanceItem();
      attendance.participant = child2.getId();
      note2["childrenAttendance"] = [attendance];

      await entityMapper.saveAll([note1, note2]);

      const mergedEntity = TestEntity.create({ ...child1, name: "A1" });
      await service.executeMerge(mergedEntity, [child1, child2]);

      const updatedNote = await entityMapper.load(Note, note2.getId());
      const newAttendance = updatedNote["childrenAttendance"].find(
        (item) => item.participant === child1.getId(),
      );
      expect(newAttendance).toBeDefined();
    } finally {
      removeLegacyNoteFieldsFromSchema();
    }
  });

  it("should update participant references in any attendance-type field when merging", async () => {
    const relatedEntity = new EntityWithAttendance();
    relatedEntity.participants = [recordA.getId(), recordB.getId()];
    relatedEntity.attendance = [
      new AttendanceItem(undefined, "", recordA.getId()),
      new AttendanceItem(undefined, "", recordB.getId()),
    ];
    await entityMapper.save(relatedEntity);

    const mergedEntity = TestEntity.create({ ...recordA, name: "A1" });
    await service.executeMerge(mergedEntity, [recordA, recordB]);

    const updated = entityMapper.get(
      EntityWithAttendance.ENTITY_TYPE,
      relatedEntity.getId(),
    ) as EntityWithAttendance;

    expect(updated.participants).toEqual([recordA.getId()]);
    expect(updated.attendance.length).toBe(2);
    expect(
      updated.attendance.every((a) => a.participant === recordA.getId()),
    ).toBe(true);
  });

  it("returns the attendance of a related record as it was before the merge", async () => {
    const relatedEntity = new EntityWithAttendance();
    relatedEntity.participants = [recordB.getId()];
    relatedEntity.attendance = [
      new AttendanceItem(undefined, "", recordB.getId()),
    ];
    await entityMapper.save(relatedEntity);

    const changes = await service.executeMerge(
      TestEntity.create({ ...recordA, name: "A1" }),
      [recordA, recordB],
    );

    const { before } = changes.find(
      ({ entity }) => entity.getId() === relatedEntity.getId(),
    );
    expect(before["attendance"][0].participant).toBe(recordB.getId());
  });

  describe("user account handling", () => {
    let entityA: TestEntityWithAccounts;
    let entityB: TestEntityWithAccounts;
    const mockUserAccount = { id: "kc-1", email: "b@test.com", enabled: true };

    beforeEach(() => {
      entityA = new TestEntityWithAccounts();
      entityB = new TestEntityWithAccounts();
      entityMapper.addAll([entityA, entityB]);
    });

    it("should delete the user account of the discarded entity on executeMerge", async () => {
      const mergedEntity = Object.assign(new TestEntityWithAccounts(), entityA);
      mergedEntity["_id"] = entityA.getId();

      await service.executeMerge(
        mergedEntity,
        [entityA, entityB],
        [null, mockUserAccount],
      );

      expect(mockUserAdminService.deleteUser).toHaveBeenCalledWith(
        entityB.getId(),
      );
      expect(mockUserAdminService.deleteUser).not.toHaveBeenCalledWith(
        entityA.getId(),
      );
    });

    it("should not call deleteUser when no account is linked to the discarded entity", async () => {
      const mergedEntity = TestEntity.create({ ...recordA, name: "A1" });
      await service.executeMerge(mergedEntity, [recordA, recordB]);

      expect(mockUserAdminService.deleteUser).not.toHaveBeenCalled();
    });

    it("should not delete secondary account when deleteSecondaryAccount is false", async () => {
      const mergedEntity = Object.assign(new TestEntityWithAccounts(), entityA);
      mergedEntity["_id"] = entityA.getId();

      await service.executeMerge(
        mergedEntity,
        [entityA, entityB],
        [null, mockUserAccount],
        false,
      );

      expect(mockUserAdminService.deleteUser).not.toHaveBeenCalled();
    });

    it("should update selected account when accountUpdate payload is provided", async () => {
      const mergedEntity = Object.assign(new TestEntityWithAccounts(), entityA);
      mergedEntity["_id"] = entityA.getId();

      await service.executeMerge(
        mergedEntity,
        [entityA, entityB],
        [null, null],
        true,
        {
          accountId: "kc-1",
          update: { roles: [{ id: "role-1", name: "Admin" }] },
        },
      );

      expect(mockUserAdminService.updateUser).toHaveBeenCalledWith("kc-1", {
        roles: [{ id: "role-1", name: "Admin" }],
      });
    });

    it("should open dialog for entities with user accounts enabled", async () => {
      await service.showMergeDialog([entityA, entityB], TestEntityWithAccounts);

      expect(matDialog.open).toHaveBeenCalled();
    });
  });
});
