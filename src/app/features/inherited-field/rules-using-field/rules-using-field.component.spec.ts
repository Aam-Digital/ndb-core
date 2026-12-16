import { TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Subject } from "rxjs";
import { RulesUsingFieldComponent } from "./rules-using-field.component";
import { AdminEntityService } from "#src/app/core/admin/admin-entity.service";
import { EntityActionsService } from "#src/app/core/entity/entity-actions/entity-actions.service";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { InheritedFieldRule } from "../inherited-field-rules";
import {
  MatDialogMock,
  mockMatDialog,
  mockMatDialogRef,
} from "#src/app/utils/test-utils/dialog-mocks";

describe("RulesUsingFieldComponent", () => {
  let component: RulesUsingFieldComponent;
  let dialog: MatDialogMock;
  let adminEntityService: {
    entitySchemaUpdated: Subject<void>;
    updateSchemaField: ReturnType<typeof vi.fn>;
    setAndSaveEntityConfig: ReturnType<typeof vi.fn>;
  };

  const rule: InheritedFieldRule = {
    kind: "inherit",
    sourceType: TestEntity.ENTITY_TYPE,
    entityType: TestEntity,
    fieldId: "name",
    rule: { sourceReferenceField: "ref", sourceValueField: "name" },
  };

  beforeEach(() => {
    dialog = mockMatDialog();
    adminEntityService = {
      entitySchemaUpdated: new Subject<void>(),
      updateSchemaField: vi.fn(),
      setAndSaveEntityConfig: vi.fn().mockResolvedValue({ previous: {} }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: AdminEntityService, useValue: adminEntityService },
        {
          provide: EntityActionsService,
          useValue: { showSnackbarConfirmationWithUndo: vi.fn() },
        },
        { provide: EntityRegistry, useValue: new EntityRegistry() },
      ],
    });
    component = TestBed.createComponent(
      RulesUsingFieldComponent,
    ).componentInstance;
  });

  it("saves the target entity type right away when its field is edited", async () => {
    const updatedField = { id: "name", label: "Updated" };
    dialog.open.mockReturnValue(mockMatDialogRef(updatedField));

    await component.editTargetField(rule);

    expect(dialog.open.mock.calls[0][1].data.entityType).toBe(TestEntity);
    expect(adminEntityService.updateSchemaField).toHaveBeenCalledWith(
      TestEntity,
      "name",
      updatedField,
    );
    expect(adminEntityService.setAndSaveEntityConfig).toHaveBeenCalledWith(
      TestEntity,
    );
  });

  it("saves nothing when the dialog is cancelled", async () => {
    await component.editTargetField(rule);

    expect(adminEntityService.setAndSaveEntityConfig).not.toHaveBeenCalled();
  });
});
