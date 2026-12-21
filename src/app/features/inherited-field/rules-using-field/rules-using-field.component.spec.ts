import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MatDialog } from "@angular/material/dialog";
import { Subject } from "rxjs";
import { RulesUsingFieldComponent } from "./rules-using-field.component";
import { AdminEntityService } from "#src/app/core/admin/admin-entity.service";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { Entity, EntityConstructor } from "#src/app/core/entity/model/entity";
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
  let modifiedTypes: EntityConstructor[];
  let adminEntityService: {
    entitySchemaUpdated: Subject<void>;
    updateSchemaField: ReturnType<typeof vi.fn>;
    relatedEntityModified: Subject<EntityConstructor>;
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
      relatedEntityModified: new Subject<EntityConstructor>(),
    };
    modifiedTypes = [];
    adminEntityService.relatedEntityModified.subscribe((type) =>
      modifiedTypes.push(type),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: AdminEntityService, useValue: adminEntityService },
        { provide: EntityRegistry, useValue: new EntityRegistry() },
      ],
    });
    fixture = TestBed.createComponent(RulesUsingFieldComponent);
    component = fixture.componentInstance;
  });

  it("hands the target entity type to the admin page for saving when its field is edited", async () => {
    const updatedField = { id: "name", label: "Updated" };
    dialog.open.mockReturnValue(mockMatDialogRef(updatedField));

    await component.editTargetField(rule);

    expect(dialog.open.mock.calls[0][1].data.entityType).toBe(TestEntity);
    expect(adminEntityService.updateSchemaField).toHaveBeenCalledWith(
      TestEntity,
      "name",
      updatedField,
    );
    expect(modifiedTypes).toEqual([TestEntity]);
  });

  it("updates the list after every schema change", () => {
    class TargetEntity extends Entity {
      static override readonly ENTITY_TYPE = "RulesTargetEntity";
    }
    TargetEntity.schema = new Map([
      ["ref", { dataType: "entity", additional: TestEntity.ENTITY_TYPE }],
    ]);
    TestBed.inject(EntityRegistry).set(TargetEntity.ENTITY_TYPE, TargetEntity);
    fixture.componentRef.setInput("entityType", TestEntity);
    fixture.componentRef.setInput("fieldId", "name");
    expect(component.rules()).toEqual([]);

    TargetEntity.schema.set("copied", {
      defaultValue: { mode: "inherited-field", config: rule.rule },
    });
    adminEntityService.entitySchemaUpdated.next();
    expect(component.rules().map((r) => r.fieldId)).toEqual(["copied"]);

    TargetEntity.schema.delete("copied");
    adminEntityService.entitySchemaUpdated.next();
    expect(component.rules()).toEqual([]);
  });

  it("changes nothing when the dialog is cancelled", async () => {
    await component.editTargetField(rule);

    expect(adminEntityService.updateSchemaField).not.toHaveBeenCalled();
    expect(modifiedTypes).toEqual([]);
  });
});
