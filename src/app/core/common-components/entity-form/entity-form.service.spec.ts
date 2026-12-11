import { TestBed, waitForAsync } from "@angular/core/testing";

import { EntityFormService } from "./entity-form.service";
import {
  EntityForm,
  EntityFormGroup,
  EntityFormSavedEvent,
} from "#src/app/core/common-components/entity-form/entity-form";
import {
  AbstractControl,
  FormControl,
  UntypedFormControl,
  UntypedFormGroup,
} from "@angular/forms";
import { Entity } from "../../entity/model/entity";
import { ChildSchoolRelation } from "../../../child-dev-project/children/model/childSchoolRelation";
import { EntityAbility } from "../../permissions/ability/entity-ability";
import { InvalidFormFieldError } from "./invalid-form-field.error";
import { UnsavedChangesService } from "../../entity-details/form/unsaved-changes.service";
import { MockDestroyRef } from "../../../utils/mock-destroy-ref";
import {
  EntitySchemaField,
  PLACEHOLDERS,
} from "../../entity/schema/entity-schema-field";
import { MockedTestingModule } from "../../../utils/mocked-testing.module";
import { DatabaseField } from "../../entity/database-field.decorator";
import { EntitySchemaService } from "../../entity/schema/entity-schema.service";
import { FormFieldConfig } from "./FormConfig";
import { TEST_USER } from "../../user/demo-user-generator.service";
import { CurrentUserSubject } from "../../session/current-user-subject";
import moment from "moment";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { MockEntityMapperService } from "../../entity/entity-mapper/mock-entity-mapper-service";
import { EntityDatatype } from "../../basic-datatypes/entity/entity.datatype";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { EventEmitter } from "@angular/core";
import { Logging } from "../../logging/logging.service";
import { ConfirmationDialogService } from "../confirmation-dialog/confirmation-dialog.service";
import {
  ConfirmationDialogMock,
  mockConfirmationDialog,
} from "../../../utils/test-utils/dialog-mocks";
import { DatabaseEntity } from "../../entity/database-entity.decorator";
import { DateRangeValue } from "../../basic-datatypes/date-range/date-range.datatype";
import { createEmbeddedEntity } from "../../entity/model/embedded-entity";

@DatabaseEntity("EntityFormServiceTestAction")
class EntityFormServiceTestAction extends Entity {
  static override readonly toStringAttributes = ["name"];

  @DatabaseField() name: string;
  @DatabaseField({
    dataType: "entity",
    additional: "EntityFormServiceTestAction",
  })
  parent: string;
  @DatabaseField({
    dataType: "date-range",
    validators: { withinParent: { parentReferenceField: "parent" } },
  })
  period: DateRangeValue;
  @DatabaseField() center: string;
  @DatabaseField({
    dataType: "entity",
    additional: "EntityFormServiceTestAction",
    isArray: true,
    validators: {
      selectionCondition: { center: { $in: ["$current_record.center"] } },
    },
  })
  participants: string[];
}

@DatabaseEntity("EntityFormServiceTestDefaults")
class EntityFormServiceTestDefaults extends Entity {
  @DatabaseField() name: string;
  @DatabaseField({
    dataType: "entity",
    additional: "EntityFormServiceTestDefaults",
  })
  parent: string;
  @DatabaseField() category: string;
  @DatabaseField({
    defaultValue: {
      mode: "inherited-field",
      config: { sourceReferenceField: "parent", sourceValueField: "category" },
    },
  })
  inheritedCategory: string;
  @DatabaseField({
    defaultValue: { mode: "static", config: { value: "open" } },
  })
  status: string;

  static create(values: Partial<EntityFormServiceTestDefaults>) {
    return Object.assign(new EntityFormServiceTestDefaults(), values);
  }
}

describe("EntityFormService", () => {
  let service: EntityFormService;
  let destroyRef: MockDestroyRef;
  let confirmationDialog: ConfirmationDialogMock;

  /** wrapper passing a controllable DestroyRef to the service under test */
  const createForm = <T extends Entity>(
    formFields: Parameters<EntityFormService["createEntityForm"]>[0],
    entity: T,
    withPermissionCheck?: boolean,
    withDefaultValues?: boolean,
    singleRecord?: boolean,
  ) =>
    service.createEntityForm(
      formFields,
      entity,
      destroyRef,
      withPermissionCheck,
      withDefaultValues,
      singleRecord,
    );

  beforeEach(waitForAsync(() => {
    confirmationDialog = mockConfirmationDialog();
    TestBed.configureTestingModule({
      imports: [MockedTestingModule.withState()],
      providers: [
        { provide: ConfirmationDialogService, useValue: confirmationDialog },
      ],
    });
    service = TestBed.inject(EntityFormService);
    destroyRef = new MockDestroyRef();
  }));

  it("should not save invalid entities", async () => {
    const entity = new Entity("initialId");
    const copyEntity = entity.copy();
    vi.spyOn(entity, "copy").mockReturnValue(copyEntity);
    vi.spyOn(copyEntity, "assertValid").mockImplementation(() => {
      throw new Error();
    });

    const formGroup = new UntypedFormGroup({
      _id: new FormControl("newId"),
    });
    const entityForm = createMockEntityForm(entity, formGroup);

    await expect(service.saveChanges(entityForm, entity)).rejects.toThrow();
    expect(entity.getId()).not.toBe(`${Entity.ENTITY_TYPE}:newId`);
  });

  it("should update entity if saving is successful", async () => {
    const entity = new Entity("initialId");
    const formGroup = new UntypedFormGroup({
      _id: new UntypedFormControl(`${Entity.ENTITY_TYPE}:newId`),
    });
    const entityForm = createMockEntityForm(entity, formGroup);
    TestBed.inject(EntityAbility).update([
      { subject: "Entity", action: "create" },
    ]);

    await service.saveChanges(entityForm, entity);

    expect(entity.getId()).toBe(`${Entity.ENTITY_TYPE}:newId`);
  });

  it("should mark form pristine and disable it after saving", async () => {
    const entity = new Entity("initialId");
    const formGroup = new UntypedFormGroup({
      _id: new UntypedFormControl(`${Entity.ENTITY_TYPE}:newId`),
    });
    TestBed.inject(EntityAbility).update([
      { subject: "Entity", action: "create" },
    ]);
    const entityForm = createMockEntityForm(entity, formGroup);

    await service.saveChanges(entityForm, entity);

    expect(formGroup.pristine).toBe(true);
    // form status change is needed for EditFileComponent to start file upload, for example
    expect(formGroup.disabled).toBe(true);
  });

  it("should throw an error when trying to create a entity with missing permissions", async () => {
    TestBed.inject(EntityAbility).update([
      { subject: "all", action: "manage" },
      {
        subject: TestEntity.ENTITY_TYPE,
        action: "create",
        inverted: true,
        conditions: { name: "un-permitted entity" },
      },
    ]);
    const school = new TestEntity();

    const formGroup = new UntypedFormGroup({
      name: new UntypedFormControl("normal school"),
    });
    const entityForm = createMockEntityForm(school, formGroup);

    await service.saveChanges(entityForm, school);
    expect(school.name).toBe("normal school");

    formGroup.patchValue({ name: "un-permitted entity" });
    const result = service.saveChanges(entityForm, school);
    await expect(result).rejects.toThrow();
    expect(school.name).toBe("normal school");
  });

  it("should create forms with the validators included", async () => {
    TestEntity.schema.set("result", {
      validators: { range: { min: 0, max: 100 }, required: true },
    });

    const formFields = [{ id: "name" }, { id: "result" }];
    const form = await createForm(formFields, new TestEntity());

    // the configured validators run as async validators
    const settled = () =>
      vi.waitFor(() => expect(form.formGroup.pending).toBe(false));
    await settled();
    expect(form.formGroup.valid).toBe(false);

    // @ts-ignore "result" field was temporarily added for this test
    form.formGroup.patchValue({ result: 100 });
    await settled();
    expect(form.formGroup.valid).toBe(true);

    // @ts-ignore "result" field was temporarily added for this test
    form.formGroup.patchValue({ result: 101 });
    await settled();
    expect(form.formGroup.valid).toBe(false);

    TestEntity.schema.delete("result");
  });

  it("should add validators for fields restricted by permission conditions", async () => {
    TestBed.inject(EntityAbility).update([
      {
        subject: TestEntity.ENTITY_TYPE,
        action: "manage",
        conditions: { name: "permitted name" },
      },
    ]);

    const form = await createForm(
      [{ id: "name" }, { id: "other" }],
      new TestEntity(),
    );
    const nameControl = form.formGroup.get("name");

    nameControl.setValue("some other name");
    expect(nameControl.errors["permissionCondition"].errorMessage).toContain(
      "permitted name",
    );

    nameControl.setValue("permitted name");
    expect(nameControl.valid).toBe(true);

    // field not part of the rule conditions stays unrestricted
    const otherControl = form.formGroup.get("other");
    otherControl.setValue("anything");
    expect(otherControl.valid).toBe(true);
  });

  it("should add validators for fields denied by inverted permission rules", async () => {
    TestBed.inject(EntityAbility).update([
      { subject: TestEntity.ENTITY_TYPE, action: "manage" },
      {
        subject: TestEntity.ENTITY_TYPE,
        action: "manage",
        inverted: true,
        conditions: { name: "forbidden name" },
      },
    ]);

    // an existing entity, as for "create" the field is disabled through the
    // condition-less permission check on the empty new entity instead
    const entity = new TestEntity();
    entity.name = "original name";
    entity._rev = "1";

    const form = await createForm([{ id: "name" }], entity);
    const nameControl = form.formGroup.get("name");

    nameControl.setValue("forbidden name");
    expect(nameControl.errors["permissionCondition"]).toBeTruthy();

    nameControl.setValue("any other name");
    expect(nameControl.valid).toBe(true);
  });

  it("should not add permission condition validators to the inner fields of an embedded entry", async () => {
    TestBed.inject(EntityAbility).update([
      { subject: "all", action: "manage", conditions: { name: "permitted" } },
    ]);
    const record = new TestEntity();
    record.name = "permitted";
    record._rev = "1";
    const entry = createEmbeddedEntity(
      new Map([["name", { dataType: "string" }]]),
      { record, field: "entries", existing: true },
    );

    const form = await createForm([{ id: "name" }], entry);
    // the entry's inner fields are not known to the type of the form
    const nameControl: AbstractControl = form.formGroup.get("name");
    nameControl.setValue("any value of the entry");

    expect(nameControl.enabled).toBe(true);
    expect(nameControl.valid).toBe(true);
  });

  it("should use create permissions to disable fields when creating a new entity", async () => {
    const formFields = [{ id: "name" }, { id: "dateOfBirth" }];
    TestBed.inject(EntityAbility).update([
      {
        subject: TestEntity.ENTITY_TYPE,
        action: "read",
        fields: ["name", "dateOfBirth"],
      },
      { subject: TestEntity.ENTITY_TYPE, action: "update", fields: ["name"] },
      {
        subject: TestEntity.ENTITY_TYPE,
        action: "create",
        fields: ["dateOfBirth"],
      },
    ]);

    const formGroup = await createForm(formFields, new TestEntity());

    expect(formGroup.formGroup.get("name").disabled).toBe(true);
    expect(formGroup.formGroup.get("dateOfBirth").enabled).toBe(true);
  });

  it("should always keep properties disabled if user does not have 'update' permissions for them", async () => {
    const formFields = [{ id: "name" }, { id: "dateOfBirth" }];
    TestBed.inject(EntityAbility).update([
      {
        subject: TestEntity.ENTITY_TYPE,
        action: "read",
        fields: ["name", "dateOfBirth"],
      },
      { subject: TestEntity.ENTITY_TYPE, action: "update", fields: ["name"] },
    ]);

    const child = new TestEntity();
    child._rev = "foo"; // "not new" state

    const form = await createForm(formFields, child);

    expect(form.formGroup.get("name").enabled).toBe(true);
    expect(form.formGroup.get("dateOfBirth").disabled).toBe(true);

    form.formGroup.disable();

    expect(form.formGroup.get("name").disabled).toBe(true);
    expect(form.formGroup.get("dateOfBirth").disabled).toBe(true);

    form.formGroup.enable();

    expect(form.formGroup.get("name").enabled).toBe(true);
    expect(form.formGroup.get("dateOfBirth").disabled).toBe(true);
  });

  it("should create a error if form is invalid", async () => {
    const formFields = [{ id: "schoolId" }, { id: "start" }];
    const form = await createForm(formFields, new ChildSchoolRelation());

    return expect(
      service.saveChanges(form, new ChildSchoolRelation()),
    ).rejects.toEqual(expect.any(InvalidFormFieldError));
  });

  describe("date range fields", () => {
    const march = new Date(2026, 2, 1);
    const may = new Date(2026, 4, 31);
    const june = new Date(2026, 5, 15);

    it("rejects a range that ends before it starts, as a rule of the datatype that needs no config", async () => {
      const form = await createForm(
        [{ id: "period" }],
        new EntityFormServiceTestAction(),
      );

      form.formGroup.get("period").setValue({ start: may, end: march });

      expect(form.formGroup.get("period").errors?.dateRange).toBeTruthy();
    });

    it("checks the range again when the parent link entered in the same form changes", async () => {
      const parent = Object.assign(new EntityFormServiceTestAction("parent"), {
        name: "Training",
        period: { start: march, end: may },
      });
      (TestBed.inject(EntityMapperService) as MockEntityMapperService).add(
        parent,
      );
      const form = await createForm(
        [{ id: "parent" }, { id: "period" }],
        new EntityFormServiceTestAction(),
      );
      const period = form.formGroup.get("period");
      period.setValue({ start: may, end: june });
      await vi.waitFor(() => expect(period.pending).toBe(false));
      expect(period.errors).toBeNull();

      form.formGroup.get("parent").setValue(parent.getId());

      await vi.waitFor(() =>
        expect(period.errors?.withinParent?.warning).toBe(true),
      );
    });
  });

  describe("link fields with a selectionCondition", () => {
    const fromBerlin = Object.assign(
      new EntityFormServiceTestAction("berlin"),
      { name: "Anna", center: "BERLIN" },
    );
    const recordInHamburg = () =>
      Object.assign(new EntityFormServiceTestAction(), { center: "HAMBURG" });

    beforeEach(() =>
      (TestBed.inject(EntityMapperService) as MockEntityMapperService).add(
        fromBerlin,
      ),
    );

    it("warns about a selected record not matching the condition, and checks again when the field it compares with changes", async () => {
      const form = await createForm(
        [{ id: "center" }, { id: "participants" }],
        recordInHamburg(),
      );
      // a field following the record holds its state from before the change while the validator checks it
      form.currentRecord();
      // the value of a multi-select field is one array, not a FormArray as typed
      const participants: AbstractControl = form.formGroup.get("participants");

      participants.markAsDirty(); // like a user selecting a record
      participants.setValue([fromBerlin.getId()]);
      await vi.waitFor(() =>
        expect(participants.errors?.selectionCondition?.warning).toBe(true),
      );

      form.formGroup.get("center").setValue("BERLIN");
      await vi.waitFor(() => expect(participants.errors).toBeNull());
    });

    it("does not warn about records linked before, until the field the condition compares with is changed", async () => {
      const loadType = vi.spyOn(
        TestBed.inject(EntityMapperService),
        "loadType",
      );
      const record = Object.assign(recordInHamburg(), {
        participants: [fromBerlin.getId()],
      });
      const form = await createForm(
        [{ id: "center" }, { id: "participants" }],
        record,
      );
      const participants: AbstractControl = form.formGroup.get("participants");
      await vi.waitFor(() => expect(participants.pending).toBe(false));
      expect(participants.errors).toBeNull();
      expect(loadType).not.toHaveBeenCalled();

      const center = form.formGroup.get("center");
      center.markAsDirty(); // like a user changing it
      center.setValue("MUNICH");
      await vi.waitFor(() =>
        expect(participants.errors?.selectionCondition?.warning).toBe(true),
      );
    });

    it("does not compare with a record if the form edits several records at once (bulk edit)", async () => {
      const form = await createForm(
        [{ id: "participants" }],
        recordInHamburg(),
        true,
        true,
        false,
      );
      expect(form.currentRecord()).toBeUndefined();
      // the value of a multi-select field is one array, not a FormArray as typed
      const participants: AbstractControl = form.formGroup.get("participants");

      participants.markAsDirty(); // like a user selecting a record
      participants.setValue([fromBerlin.getId()]);
      await vi.waitFor(() => expect(participants.pending).toBe(false));

      expect(participants.errors).toBeNull();
    });
  });

  describe("warnings (validation errors marked with `warning: true`)", () => {
    const warning = () => ({
      withinParent: {
        warning: true,
        errorMessage: "Outside the period of Training",
      },
    });

    function entityFormWith(controls: Record<string, FormControl>) {
      TestBed.inject(EntityAbility).update([
        { subject: "Entity", action: "create" },
      ]);
      const entity = new Entity("1");
      return {
        entity,
        entityForm: createMockEntityForm(
          entity,
          new UntypedFormGroup(controls),
        ),
      };
    }

    it("asks to confirm the warnings and saves after confirming them", async () => {
      const { entity, entityForm } = entityFormWith({
        period: new FormControl("x", { validators: warning }),
      });

      await service.saveChanges(entityForm, entity);

      expect(confirmationDialog.getConfirmation).toHaveBeenCalledWith(
        expect.any(String),
        expect.stringContaining("Outside the period of Training"),
        expect.anything(),
      );
      expect(entityForm.formGroup.disabled).toBe(true);
    });

    it("reports changes synced in while confirming the warnings as the previous state, not as changes of this save", async () => {
      const { entity, entityForm } = entityFormWith({
        period: new FormControl("x", { validators: warning }),
      });
      confirmationDialog.getConfirmation.mockImplementation(async () => {
        entity["synced"] = "by another user";
        return true;
      });
      const events: unknown[] = [];
      entityForm.onFormStateChange.subscribe((e) => events.push(e));

      await service.saveChanges(entityForm, entity);

      const saved = events.find(
        (e): e is EntityFormSavedEvent => e instanceof EntityFormSavedEvent,
      );
      expect(saved.previousEntity["synced"]).toBe("by another user");
    });

    it("does not save if the warnings are not confirmed", async () => {
      confirmationDialog.getConfirmation.mockResolvedValue(false);
      const { entity, entityForm } = entityFormWith({
        period: new FormControl("x", { validators: warning }),
      });

      await expect(service.saveChanges(entityForm, entity)).rejects.toEqual(
        expect.any(InvalidFormFieldError),
      );
      expect(entityForm.formGroup.enabled).toBe(true);
    });

    it("does not ask about warnings while another field has a real error", async () => {
      const { entity, entityForm } = entityFormWith({
        period: new FormControl("x", { validators: warning }),
        name: new FormControl("", { validators: () => ({ required: true }) }),
      });

      await expect(service.saveChanges(entityForm, entity)).rejects.toEqual(
        expect.any(InvalidFormFieldError),
      );
      expect(confirmationDialog.getConfirmation).not.toHaveBeenCalled();
    });
  });

  it("should set pending changes once a form is edited and reset it once saved or canceled", async () => {
    const formFields = [{ id: "inactive" }];
    const form = await createForm(formFields, new Entity());
    const unsavedChanges = TestBed.inject(UnsavedChangesService);

    form.formGroup.markAsDirty();
    form.formGroup.get("inactive").setValue(true);
    expect(unsavedChanges.pending()).toBe(true);

    TestBed.inject(EntityAbility).update([
      { action: "manage", subject: "all" },
    ]);
    await service.saveChanges(form, new Entity());

    expect(unsavedChanges.pending()).toBe(false);

    form.formGroup.markAsDirty();
    form.formGroup.get("inactive").setValue(true);
    expect(unsavedChanges.pending()).toBe(true);

    service.resetForm(form, new Entity());

    expect(unsavedChanges.pending()).toBe(false);
  });

  it("should disable fields that have readonlyAfterSet validator and have a value", async () => {
    const formFields = [{ id: "name", validators: { readonlyAfterSet: true } }];
    const formWithNewEntity = await createForm(formFields, new TestEntity());
    formWithNewEntity.formGroup.controls["name"].setValue("test");
    // should not disable while still editing the first time
    expect(formWithNewEntity.formGroup.get("name").disabled).toBe(false);

    const formWithExistingEntity = await createForm(
      formFields,
      TestEntity.create({ name: "existing name", _rev: "1" }),
    );
    expect(formWithExistingEntity.formGroup.get("name").disabled).toBe(true);
  });

  it("should reset form on cancel, including special fields with getter", async () => {
    class MockEntity extends Entity {
      @DatabaseField()
      simpleField = "original";

      @DatabaseField()
      get getterField(): string {
        return this._getterValue;
      }

      set getterField(value) {
        this._getterValue = value;
      }

      private _getterValue: string = "original value";

      @DatabaseField()
      emptyField;
    }

    const formFields = ["simpleField", "getterField", "emptyField"];
    const mockEntity = new MockEntity();
    const form = await createForm(formFields, mockEntity);

    form.formGroup.get("simpleField").setValue("new");
    form.formGroup.get("getterField").setValue("new value");
    form.formGroup.get("emptyField").setValue("value");

    service.resetForm(form, mockEntity);

    expect(form.formGroup.get("simpleField").value).toBe("original");
    expect(form.formGroup.get("getterField").value).toBe("original value");
    expect(form.formGroup.get("emptyField").value).toBeUndefined();
  });

  it("provides the record with the current, possibly unsaved values of the form", async () => {
    const entity = TestEntity.create({ name: "Saved", other: "BERLIN" });
    const form = await createForm(["name", "other"], entity);
    expect(form.currentRecord().other).toBe("BERLIN");

    form.formGroup.get("other").setValue("HAMBURG");
    form.formGroup.get("other").disable(); // disabled fields still count, like for display conditions

    expect(form.currentRecord().other).toBe("HAMBURG");
    expect(form.currentRecord().name).toBe("Saved");
    expect(entity.other, "the saved record is not changed").toBe("BERLIN");
  });

  it("builds one record state per change, shared by all fields following the form", async () => {
    const form = await createForm(["name"], new TestEntity());
    const before = form.currentRecord();
    expect(form.currentRecord()).toBe(before);

    form.formGroup.get("name").patchValue("changed");

    expect(form.currentRecord()).not.toBe(before);
    expect(form.currentRecord().name).toBe("changed");
    expect(form.currentRecord()).toBe(form.currentRecord());
  });

  it("should clear pending changes and stop tracking once the DestroyRef is destroyed (no leak)", async () => {
    const unsavedChanged = TestBed.inject(UnsavedChangesService);
    const formFields = [{ id: "inactive" }];
    const formGroup = await createForm(formFields, new Entity());
    formGroup.formGroup.markAsDirty();
    formGroup.formGroup.get("inactive").setValue(true);

    expect(unsavedChanged.pending()).toBe(true);

    // Simulate the hosting component/dialog being destroyed while still dirty
    // (e.g. cancelling a dialog). The leaked-subscription bug left this pending forever.
    destroyRef.destroy();

    expect(unsavedChanged.pending()).toBe(false);

    // Changes are not listened to anymore
    formGroup.formGroup.markAsDirty();
    formGroup.formGroup.get("inactive").setValue(true);

    expect(unsavedChanged.pending()).toBe(false);
  });

  it("should not throw (NG0911) and should clear unsaved-changes state if the DestroyRef is already destroyed when the form finishes creating (async race, e.g. navigated away while the form was still loading)", async () => {
    const unsavedChanged = TestBed.inject(UnsavedChangesService);
    const formFields = [{ id: "inactive" }];

    destroyRef.destroy();

    await expect(createForm(formFields, new Entity())).resolves.toBeDefined();
    expect(unsavedChanged.pending()).toBe(false);
  });

  it("should assign default values", async () => {
    const schema: EntitySchemaField = {
      defaultValue: {
        mode: "static",
        config: { value: 1 },
      },
    };
    TestEntity.schema.set("test", schema);

    let form = await createForm([{ id: "test" }], new TestEntity());
    expect(form.formGroup.get("test").value).toEqual(1);

    schema.defaultValue = {
      mode: "dynamic",
      config: { value: PLACEHOLDERS.NOW },
    };

    form = await createForm([{ id: "test" }], new TestEntity());
    expect(
      moment(form.formGroup.get("test").value).isSame(moment(), "minutes"),
    ).toBe(true);

    schema.defaultValue = {
      mode: "dynamic",
      config: { value: PLACEHOLDERS.CURRENT_USER },
    };
    form = await createForm([{ id: "test" }], new TestEntity());
    expect(form.formGroup.get("test").value).toEqual(
      `${TestEntity.ENTITY_TYPE}:${TEST_USER}`,
    );

    schema.dataType = EntityDatatype.dataType;
    schema.isArray = true;
    form = await createForm([{ id: "test" }], new TestEntity());
    expect(form.formGroup.get("test").value).toEqual([
      `${TestEntity.ENTITY_TYPE}:${TEST_USER}`,
    ]);

    TestEntity.schema.delete("test");
  });

  describe("default values of fields that are not part of the form", () => {
    let parentA: EntityFormServiceTestDefaults;
    let parentB: EntityFormServiceTestDefaults;

    beforeEach(async () => {
      TestBed.inject(EntityAbility).update([
        { action: "manage", subject: "all" },
      ]);
      parentA = EntityFormServiceTestDefaults.create({ category: "A" });
      parentB = EntityFormServiceTestDefaults.create({ category: "B" });
      await TestBed.inject(EntityMapperService).saveAll([parentA, parentB]);
    });

    it("saves them with the new record, e.g. one created from the view of its parent", async () => {
      const entity = EntityFormServiceTestDefaults.create({
        parent: parentA.getId(),
      });

      const form = await createForm([{ id: "name" }], entity);
      await service.saveChanges(form, entity);

      expect(entity.status).toBe("open");
      expect(entity.inheritedCategory).toBe("A");
    });

    it("inherits the value of the parent selected in the form", async () => {
      const entity = EntityFormServiceTestDefaults.create({
        parent: parentA.getId(),
      });

      const form = await createForm([{ id: "parent" }], entity);
      form.formGroup.get("parent").setValue(parentB.getId());
      await vi.waitFor(() => expect(entity.inheritedCategory).toBe("B"));
      await service.saveChanges(form, entity);

      expect(entity.inheritedCategory).toBe("B");
    });

    it("leaves an inherited field empty if the parent cannot be loaded, still saving the other default values", async () => {
      const entity = EntityFormServiceTestDefaults.create({
        parent: `${EntityFormServiceTestDefaults.ENTITY_TYPE}:missing`,
      });

      const form = await createForm([{ id: "name" }], entity);
      await service.saveChanges(form, entity);

      const saved = await TestBed.inject(EntityMapperService).load(
        EntityFormServiceTestDefaults,
        entity.getId(),
      );
      expect(saved.inheritedCategory).toBeUndefined();
      expect(saved.status).toBe("open");
    });

    it("does not set them in a form that does not edit one single record (bulk edit)", async () => {
      const entity = new EntityFormServiceTestDefaults();

      await createForm([{ id: "name" }], entity, true, true, false);

      expect(entity.status).toBeUndefined();
    });
  });

  it("should allow creating a form without applying default values", async () => {
    TestEntity.schema.set("test", {
      defaultValue: {
        mode: "static",
        config: { value: 1 },
      },
    });

    const form = await createForm(
      [{ id: "test" }],
      new TestEntity(),
      true,
      false,
    );
    expect(form.formGroup.get("test").value).toEqual(null);

    TestEntity.schema.delete("test");
  });

  it("should not fail if user entity does not exist and current user value is assigned", async () => {
    TestBed.inject(CurrentUserSubject).next(undefined);

    // simple property
    TestEntity.schema.set("user", {
      defaultValue: {
        mode: "dynamic",
        config: { value: PLACEHOLDERS.CURRENT_USER },
      },
    });
    let form = await createForm([{ id: "user" }], new TestEntity());
    expect(form.formGroup.get("user").value).toEqual(null);

    // array property
    TestEntity.schema.get("user").dataType = EntityDatatype.dataType;
    TestEntity.schema.get("user").isArray = true;
    form = await createForm([{ id: "user" }], new TestEntity());
    expect(form.formGroup.get("user").value).toEqual(null);

    TestEntity.schema.delete("user");
  });

  it("should not assign default values to existing entities", async () => {
    TestEntity.schema.set("test", {
      defaultValue: {
        mode: "static",
        config: { value: 1 },
      },
    });

    const entity = new TestEntity();
    entity._rev = "1-existing_entity";
    const form = await createForm([{ id: "test" }], entity);
    expect(form.formGroup.get("test").value).toEqual(null);

    TestEntity.schema.delete("test");
  });

  it("should not overwrite existing values with default value", async () => {
    TestEntity.schema.set("test", {
      defaultValue: {
        mode: "static",
        config: { value: 1 },
      },
    });

    const entity = new TestEntity();
    entity["test"] = 2;
    const form = await createForm([{ id: "test" }], entity);
    expect(form.formGroup.get("test").value).toEqual(2);

    TestEntity.schema.delete("test");
  });

  it("should not save 'null' as value from empty form fields", async () => {
    TestEntity.schema.set("test", { dataType: "string" });

    const entity = new TestEntity();
    const form = await createForm([{ id: "test" }], entity);
    form.formGroup.get("test").reset();
    expect(form.formGroup.get("test").getRawValue()).toEqual(null);

    await service.saveChanges(form, entity);

    const entityMapper = TestBed.inject(
      EntityMapperService,
    ) as MockEntityMapperService;
    const actualSaved = entityMapper.get(entity.getType(), entity.getId());
    expect(actualSaved).toEqual(entity);
    // service should remove 'null' value, which are the default for empty form fields
    expect(actualSaved["test"]).not.toEqual(null);

    TestEntity.schema.delete("test");
  });

  it("should remove fields cleared in the form from the saved entity", async () => {
    TestEntity.schema.set("test", { dataType: "string" });
    // fields of configured entity types are defined on the prototype
    Object.defineProperty(TestEntity.prototype, "test", {
      value: undefined,
      writable: true,
      configurable: true,
    });
    const entity = new TestEntity();
    entity["test"] = "old value";
    const form = await createForm([{ id: "test" }], entity);
    form.formGroup.get("test").setValue(null as never);

    await service.saveChanges(form, entity);

    expect(entity["test"]).toBeUndefined();

    delete TestEntity.prototype["test"];
    TestEntity.schema.delete("test");
  });

  it("should trim leading/trailing whitespace from string fields on save", async () => {
    TestBed.inject(EntityAbility).update([
      { action: "manage", subject: "all" },
    ]);

    const entity = new TestEntity();
    const form = await createForm([{ id: "name" }], entity);
    form.formGroup.get("name").setValue("  John  ");

    await service.saveChanges(form, entity);

    expect(entity["name"]).toBe("John");
    // form control is kept in sync with the trimmed persisted value, so the
    // entity's own save echo is not mistaken for an external conflicting change
    expect(form.formGroup.get("name").value).toBe("John");
  });

  it("should add column definitions from property schema", () => {
    class Test extends Entity {
      @DatabaseField({
        description: "Property description",
        additional: "someAdditional",
      })
      propertyField: string;
    }

    vi.spyOn(
      TestBed.inject(EntitySchemaService),
      "getComponent",
    ).mockReturnValue("PredefinedComponent");
    const entity = new Test();
    const field1: FormFieldConfig = {
      id: "fieldWithDefinition",
      editComponent: "EditComponent",
      viewComponent: "DisplayComponent",
      label: "Field with definition",
      description: "Custom tooltip",
      additional: "additional",
    };
    const field2: FormFieldConfig = { id: "propertyField", label: "Property" };

    const result1 = service.extendFormFieldConfig(
      field1,
      entity.getConstructor(),
    );
    const result2 = service.extendFormFieldConfig(
      field2,
      entity.getConstructor(),
    );

    expect(result1).toEqual({
      id: "fieldWithDefinition",
      editComponent: "EditComponent",
      viewComponent: "DisplayComponent",
      label: "Field with definition",
      description: "Custom tooltip",
      additional: "additional",
    } as FormFieldConfig);
    expect(result2).toEqual({
      id: "propertyField",
      dataType: "string",
      editComponent: "PredefinedComponent",
      viewComponent: "PredefinedComponent",
      label: "Property",
      description: "Property description",
      additional: "someAdditional",
    } as FormFieldConfig);
  });

  it("should skip an incompletely configured field instead of failing the whole form", async () => {
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    const formFields = [
      { id: "name" },
      undefined as unknown as FormFieldConfig, // simulates a form field row saved without an id, e.g. from a raw config edit
      { id: "dateOfBirth" },
    ];

    const form = await createForm(formFields, new TestEntity());

    expect(form.formGroup.get("name")).toBeTruthy();
    expect(form.formGroup.get("dateOfBirth")).toBeTruthy();
    expect(form.fieldConfigs.map((f) => f.id)).toEqual(["name", "dateOfBirth"]);
    expect(errorSpy).toHaveBeenCalled();
  });

  function createMockEntityForm<T extends Entity>(
    entity: T,
    formGroup: UntypedFormGroup,
  ): EntityForm<T> {
    return {
      formGroup: formGroup as EntityFormGroup<typeof entity>,
      entity: entity,
      fieldConfigs: [],
      onFormStateChange: new EventEmitter(),
      onSave: vi.fn(),
    } as unknown as EntityForm<T>;
  }
});
