import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Subject } from "rxjs";
import { RulesUsingFieldComponent } from "./rules-using-field.component";
import { AdminEntityService } from "#src/app/core/admin/admin-entity.service";
import { EntityActionsService } from "#src/app/core/entity/entity-actions/entity-actions.service";
import { EntityConfigReadyService } from "#src/app/core/entity/entity-config-ready.service";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { Entity } from "#src/app/core/entity/model/entity";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { InheritedFieldRule } from "../inherited-field-rules";
import {
  MatDialogMock,
  mockMatDialog,
  mockMatDialogRef,
} from "#src/app/utils/test-utils/dialog-mocks";

describe("RulesUsingFieldComponent", () => {
  let component: RulesUsingFieldComponent;
  let fixture: ComponentFixture<RulesUsingFieldComponent>;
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
    fixture = TestBed.createComponent(RulesUsingFieldComponent);
    component = fixture.componentInstance;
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

  it("updates the list whenever the config is reloaded, e.g. after an undo", () => {
    class TargetEntity extends Entity {
      static override readonly ENTITY_TYPE = "RulesTargetEntity";
    }
    TargetEntity.schema = new Map([
      ["ref", { dataType: "entity", additional: TestEntity.ENTITY_TYPE }],
    ]);
    TestBed.inject(EntityRegistry).set(TargetEntity.ENTITY_TYPE, TargetEntity);
    const configReady = TestBed.inject(EntityConfigReadyService);
    configReady.markSetupCompleted();
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("fieldId", "name");
    expect(component.rules()).toEqual([]);

    TargetEntity.schema.set("copied", {
      defaultValue: { mode: "inherited-field", config: rule.rule },
    });
    configReady.markSetupCompleted();
    expect(component.rules().map((r) => r.fieldId)).toEqual(["copied"]);

    TargetEntity.schema.delete("copied");
    configReady.markSetupCompleted();
    expect(component.rules()).toEqual([]);
  });

  it("saves nothing when the dialog is cancelled", async () => {
    await component.editTargetField(rule);

    expect(adminEntityService.setAndSaveEntityConfig).not.toHaveBeenCalled();
  });
});
