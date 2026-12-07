import { signal } from "@angular/core";
import { SiteSettingsService } from "#src/app/core/site-settings/site-settings.service";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ConfigureEntityFieldValidatorComponent } from "./configure-entity-field-validator/configure-entity-field-validator.component";
import { AdminEntityFieldComponent } from "./admin-entity-field.component";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { CoreTestingModule } from "../../../../utils/core-testing.module";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { HarnessLoader } from "@angular/cdk/testing";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { MatFormFieldHarness } from "@angular/material/form-field/testing";
import { MatInputHarness } from "@angular/material/input/testing";
import { MatCheckboxHarness } from "@angular/material/checkbox/testing";
import { provideNativeDateAdapter } from "@angular/material/core";
import { Entity } from "../../../entity/model/entity";
import { ConfigurableEnumDatatype } from "../../../basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype";
import { EntityDatatype } from "../../../basic-datatypes/entity/entity.datatype";
import { StringDatatype } from "../../../basic-datatypes/string/string.datatype";
import { LongTextDatatype } from "../../../basic-datatypes/string/long-text.datatype";
import { ConfigurableEnumService } from "../../../basic-datatypes/configurable-enum/configurable-enum.service";
import { generateIdFromLabel } from "../../../../utils/generate-id-from-label/generate-id-from-label";
import { EntityRegistry } from "../../../entity/database-entity.decorator";
import { Validators } from "@angular/forms";
import { Note } from "#src/app/child-dev-project/notes/model/note";
import { TestEntity } from "../../../../utils/test-utils/TestEntity";
import { ConfirmationDialogService } from "app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { EntitySchemaField } from "../../../entity/schema/entity-schema-field";
import { DefaultDatatype } from "../../../entity/default-datatype/default.datatype";
import { AttendanceDatatype } from "#src/app/features/attendance/model/attendance.datatype";
import { MatButtonHarness } from "@angular/material/button/testing";
import { MatSelectHarness } from "@angular/material/select/testing";
import { MatTabGroupHarness } from "@angular/material/tabs/testing";
import { By } from "@angular/platform-browser";
import { AdminModule } from "../../admin.module";
import { AdminDisplayConditionButtonComponent } from "../../building-blocks/admin-display-condition-button/admin-display-condition-button.component";
import { EntityConfigService } from "../../../entity/entity-config.service";
import { TranslatableText } from "../../../config/multi-lingual-config";
import { JsonEditorService } from "../../json-editor/json-editor.service";
import { of } from "rxjs";

describe("AdminEntityFieldComponent", () => {
  let component: AdminEntityFieldComponent;
  let fixture: ComponentFixture<AdminEntityFieldComponent>;
  let loader: HarnessLoader;
  let dialogData: {
    entitySchemaField: EntitySchemaField;
    entityType: typeof Entity;
    overwriteLocally?: boolean;
  };

  let mockEnumService: any;
  let confirmationDialog: any;
  let mockJsonEditor: { openJsonEditorDialog: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockEnumService = {
      getEnum: vi.fn(),
      getEnumValues: vi.fn().mockReturnValue([]),
      listEnums: vi.fn(),
      preLoadEnums: vi.fn(),
    };
    confirmationDialog = {
      getConfirmation: vi.fn(),
    };
    confirmationDialog.getConfirmation.mockResolvedValue(true);
    mockJsonEditor = { openJsonEditorDialog: vi.fn() };
    mockEnumService.listEnums.mockReturnValue([]);
    dialogData = {
      entitySchemaField: { datatype: "" } as unknown as EntitySchemaField,
      entityType: Entity,
    };

    TestBed.configureTestingModule({
      imports: [
        AdminEntityFieldComponent,
        CoreTestingModule,
        FontAwesomeTestingModule,
        NoopAnimationsModule,
      ],
      providers: [
        // the preview of the field type in the dialog can be a date picker
        provideNativeDateAdapter(),
        {
          provide: SiteSettingsService,
          useValue: { translationsEnabled: signal(true) },
        },
        {
          provide: MAT_DIALOG_DATA,
          useValue: dialogData,
        },
        { provide: MatDialogRef, useValue: { close: () => null } },
        { provide: ConfigurableEnumService, useValue: mockEnumService },
        { provide: ConfirmationDialogService, useValue: confirmationDialog },
        { provide: JsonEditorService, useValue: mockJsonEditor },
        { provide: DefaultDatatype, useClass: AttendanceDatatype, multi: true },
      ],
    });
    // the components that edit the settings of the validation rules
    TestBed.runInInjectionContext(() => new AdminModule());
    fixture = TestBed.createComponent(AdminEntityFieldComponent);
    loader = TestbedHarnessEnvironment.loader(fixture);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function recreateComponentWithData(
    entitySchemaField: EntitySchemaField,
    entityType: typeof Entity = TestEntity,
  ) {
    dialogData.entitySchemaField = entitySchemaField;
    dialogData.entityType = entityType;
    fixture.destroy();
    fixture = TestBed.createComponent(AdminEntityFieldComponent);
    loader = TestbedHarnessEnvironment.loader(fixture);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it("should generate id (if new field) from label", async () => {
    component.schemaFieldsForm.get("label").setValue("New Label");
    await fixture.whenStable();
    expect(component.fieldIdForm.value).toBe(generateIdFromLabel("New Label"));

    component.fieldIdForm.setValue("new_id");
    component.schemaFieldsForm.get("label").setValue("Changed Label");
    await fixture.whenStable();
    expect(component.fieldIdForm.value).toBe("new_id");
  });

  it.each([
    ["saved", { rows: 4 }, { rows: 12 }],
    ["cleared", { rows: 4 }, null],
    ["cancelled", { rows: 4 }, { rows: 4 }],
  ])(
    "should edit the 'additional' of a long-text field as raw JSON (%s)",
    async (action, initial, expected) => {
      await recreateComponentWithData({
        id: "description",
        dataType: LongTextDatatype.dataType,
        additional: initial,
      });
      const dialogResult = {
        saved: { rows: 12 },
        cleared: {},
        cancelled: null,
      }[action];
      mockJsonEditor.openJsonEditorDialog.mockReturnValue(of(dialogResult));

      const button = await loader.getHarness(
        MatButtonHarness.with({ text: /Edit Type Details \(JSON\)/ }),
      );
      await button.click();
      await fixture.whenStable();

      expect(mockJsonEditor.openJsonEditorDialog).toHaveBeenCalledWith(initial);
      expect(component.additionalForm.value).toEqual(expected);
    },
  );

  it("should not offer to edit 'additional' as raw JSON for datatypes without such options", async () => {
    await recreateComponentWithData({
      id: "name",
      dataType: StringDatatype.dataType,
    });

    const buttons = await loader.getAllHarnesses(
      MatButtonHarness.with({ text: /Edit Type Details \(JSON\)/ }),
    );
    expect(buttons).toHaveLength(0);
  });

  it("should include 'additional' field only for relevant datatypes", async () => {
    const dataTypeForm = component.schemaFieldsForm.get("dataType");
    async function findAdditionalInputComponent() {
      try {
        const field = await loader.getHarness(
          MatFormFieldHarness.with({
            floatingLabelText: /Type Details.*/,
          }),
        );
        return await field.getControl(MatInputHarness);
      } catch {
        return undefined;
      }
    }

    dataTypeForm.setValue(ConfigurableEnumDatatype.dataType);
    fixture.detectChanges();
    await fixture.whenStable();
    let additionalInput = await findAdditionalInputComponent();
    expect(additionalInput).toBeTruthy();
    expect(component.additionalForm.hasValidator(Validators.required)).toBe(
      true,
    );

    dataTypeForm.setValue(StringDatatype.dataType);
    fixture.detectChanges();
    await fixture.whenStable();
    additionalInput = await findAdditionalInputComponent();
    expect(additionalInput).toBeUndefined();
    expect(component.additionalForm.value).toBeNull();
    expect(component.additionalForm.hasValidator(Validators.required)).toBe(
      false,
    );

    dataTypeForm.setValue(EntityDatatype.dataType);
    fixture.detectChanges();
    await fixture.whenStable();
    additionalInput = await findAdditionalInputComponent();
    expect(additionalInput).toBeTruthy();
    expect(component.additionalForm.hasValidator(Validators.required)).toBe(
      true,
    );
  });

  it("should keep 'additional' of datatypes without own Type Details UI when opening", async () => {
    const additional = { name: { dataType: "string" } };
    const field = {
      label: "Docs",
      dataType: "schema-embed-array",
      additional,
    } as EntitySchemaField;
    await recreateComponentWithData(field);

    expect(component.additionalForm.value).toEqual(additional);
    expect(dialogData.entitySchemaField.additional).toEqual(additional);
  });

  it("should init 'additional' options for configurable-enum", async () => {
    const mockEnumList = ["A", "B"];
    mockEnumService.listEnums.mockReturnValue(mockEnumList);

    const dataTypeForm = component.schemaFieldsForm.get("dataType");
    dataTypeForm.setValue(ConfigurableEnumDatatype.dataType);
    await fixture.whenStable();

    expect(component.typeAdditionalOptions).toEqual(
      mockEnumList.map((x) => ({ value: x, label: x })),
    );
  });

  it("should init 'additional' value from schema field for configurable-enum", async () => {
    await recreateComponentWithData({
      label: "Category",
      dataType: ConfigurableEnumDatatype.dataType,
      additional: "genders",
    } as EntitySchemaField);

    expect(component.additionalForm.value).toBe("genders");
  });
  it("should generate 'additional' value from label for configurable-enum", async () => {
    component.schemaFieldsForm.get("label").setValue("test label");
    await fixture.whenStable();

    const dataTypeForm = component.schemaFieldsForm.get("dataType");
    dataTypeForm.setValue(ConfigurableEnumDatatype.dataType);
    await fixture.whenStable();
    expect(component.additionalForm.value).toBe(
      generateIdFromLabel("test label"),
    );
  });
  it("should generate manually created 'additional' value for configurable-enum", async () => {
    const dataTypeForm = component.schemaFieldsForm.get("dataType");
    dataTypeForm.setValue(ConfigurableEnumDatatype.dataType);
    await fixture.whenStable();

    let newAdditional;
    component
      .createNewAdditionalOptionAsync("newEnumId")
      .then((result) => (newAdditional = result));
    await fixture.whenStable();

    expect(newAdditional).toEqual({
      label: "newEnumId",
      value: "newEnumId",
    });
  });

  it("should init 'additional' options for entity datatypes", async () => {
    const mockEntityTypes = [TestEntity, Note];
    const entityRegistry = TestBed.inject(EntityRegistry);
    vi.spyOn(entityRegistry, "getEntityTypes").mockReturnValue(
      mockEntityTypes.map((x) => ({ key: x.ENTITY_TYPE, value: x })),
    );

    await recreateComponentWithData({
      label: "ref",
      dataType: EntityDatatype.dataType,
      additional: TestEntity.ENTITY_TYPE,
    } as EntitySchemaField);

    const dataTypeForm = component.schemaFieldsForm.get("dataType");
    dataTypeForm.setValue(EntityDatatype.dataType);
    await fixture.whenStable();

    expect(component.additionalForm.value).toBe(TestEntity.ENTITY_TYPE);
  });

  it("should offer the multi-value option only for dataTypes supporting it", async () => {
    const dataTypeForm = component.schemaFieldsForm.get("dataType");
    async function findMultiValueCheckbox() {
      const checkboxes = await loader.getAllHarnesses(
        MatCheckboxHarness.with({ label: /allow multiple values/ }),
      );
      return checkboxes[0];
    }

    dataTypeForm.setValue(ConfigurableEnumDatatype.dataType);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(await findMultiValueCheckbox()).toBeTruthy();

    dataTypeForm.setValue(LongTextDatatype.dataType);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(await findMultiValueCheckbox()).toBeUndefined();
  });

  it("should remove isArray when switching to a dataType that does not support multiple values", async () => {
    await recreateComponentWithData({
      label: "interests",
      dataType: ConfigurableEnumDatatype.dataType,
      additional: "interests",
      isArray: true,
    } as EntitySchemaField);
    await fixture.whenStable();

    component.schemaFieldsForm
      .get("dataType")
      .setValue(LongTextDatatype.dataType);
    await fixture.whenStable();

    expect(component.schemaFieldsForm.get("isArray").value).toBeFalsy();
    // the flag has to be removed entirely, not just set to false
    expect(dialogData.entitySchemaField.isArray).toBeUndefined();
  });

  it("should remove withinParent when switching away from a date range", async () => {
    await recreateComponentWithData({
      label: "planned period",
      dataType: "date-range",
      validators: {
        required: true,
        withinParent: { parentReferenceField: "ref" },
      },
    } as EntitySchemaField);

    component.schemaFieldsForm
      .get("dataType")
      .setValue(StringDatatype.dataType);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(dialogData.entitySchemaField.validators).toEqual({
      required: true,
    });
  });

  it("should keep isArray when switching between dataTypes that support multiple values", async () => {
    await recreateComponentWithData({
      label: "related records",
      dataType: ConfigurableEnumDatatype.dataType,
      additional: "interests",
      isArray: true,
    } as EntitySchemaField);
    await fixture.whenStable();

    component.schemaFieldsForm
      .get("dataType")
      .setValue(EntityDatatype.dataType);
    await fixture.whenStable();

    expect(component.schemaFieldsForm.get("isArray").value).toBe(true);
    expect(dialogData.entitySchemaField.isArray).toBe(true);
  });

  it("should keep isArray when switching to a dataType that requires multiple values", async () => {
    // "attendance" does not offer the checkbox but enforces isArray itself
    await recreateComponentWithData({
      label: "participants",
      dataType: EntityDatatype.dataType,
      additional: TestEntity.ENTITY_TYPE,
      isArray: true,
    } as EntitySchemaField);
    await fixture.whenStable();

    component.schemaFieldsForm
      .get("dataType")
      .setValue(AttendanceDatatype.dataType);
    await fixture.whenStable();

    expect(component.schemaFieldsForm.get("isArray").value).toBe(true);
    expect(dialogData.entitySchemaField.isArray).toBe(true);
  });

  it("should support array values for entity type additional", async () => {
    await recreateComponentWithData({
      label: "related records",
      dataType: EntityDatatype.dataType,
      additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
    } as EntitySchemaField);
    await fixture.whenStable();

    expect(component.entityAdditionalMultiSelect()).toBe(true);
    expect(component.additionalForm.value).toEqual([
      TestEntity.ENTITY_TYPE,
      Note.ENTITY_TYPE,
    ]);
  });

  it("should convert entity additional from single to multi mode", async () => {
    await recreateComponentWithData({
      label: "ref",
      dataType: EntityDatatype.dataType,
      additional: TestEntity.ENTITY_TYPE,
    } as EntitySchemaField);
    await fixture.whenStable();

    await component.onEntityAdditionalSelectionModeChange({
      checked: true,
      source: { checked: true } as any,
    } as any);
    await fixture.whenStable();

    expect(component.entityAdditionalMultiSelect()).toBe(true);
    expect(component.additionalForm.value).toEqual([TestEntity.ENTITY_TYPE]);
  });

  it("should ask confirmation and clear value when switching to single mode with multiple selections", async () => {
    await recreateComponentWithData({
      label: "related records",
      dataType: EntityDatatype.dataType,
      additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
    } as EntitySchemaField);
    await fixture.whenStable();

    await component.onEntityAdditionalSelectionModeChange({
      checked: false,
      source: { checked: false } as any,
    } as any);
    await fixture.whenStable();

    expect(confirmationDialog.getConfirmation).toHaveBeenCalled();
    expect(component.entityAdditionalMultiSelect()).toBe(false);
    expect(component.additionalForm.value).toBeNull();
  });

  it("should keep multi mode when switching to single mode is not confirmed", async () => {
    confirmationDialog.getConfirmation.mockResolvedValue(false);
    await recreateComponentWithData({
      label: "related records",
      dataType: EntityDatatype.dataType,
      additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
    } as EntitySchemaField);
    await fixture.whenStable();

    const mockToggle = { checked: false };
    await component.onEntityAdditionalSelectionModeChange({
      checked: false,
      source: mockToggle as any,
    } as any);
    await fixture.whenStable();

    expect(component.entityAdditionalMultiSelect()).toBe(true);
    expect(mockToggle.checked).toBe(true);
    expect(component.additionalForm.value).toEqual([
      TestEntity.ENTITY_TYPE,
      Note.ENTITY_TYPE,
    ]);
  });

  it("should init 'additional' for attendance datatype from nested format", async () => {
    const mockEntityTypes = [TestEntity, Note];
    const entityRegistry = TestBed.inject(EntityRegistry);
    vi.spyOn(entityRegistry, "getEntityTypes").mockReturnValue(
      mockEntityTypes.map((x) => ({ key: x.ENTITY_TYPE, value: x })),
    );

    // the embedded fields can have more config, set in the JSON config
    const additional = {
      participant: {
        dataType: "entity",
        additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
        validators: { selectionCondition: { other: { $in: ["X"] } } },
      },
      remarks: { label: "Comments" },
    };
    await recreateComponentWithData({
      label: "Attendance",
      dataType: "attendance",
      isArray: true,
      additional,
    } as EntitySchemaField);
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(component.attendanceParticipantTypesForm.value).toEqual([
      TestEntity.ENTITY_TYPE,
      Note.ENTITY_TYPE,
    ]);
    expect(component.additionalForm.value).toEqual(additional);
  });

  it("should sync attendance participant type selection to nested additional format", async () => {
    const mockEntityTypes = [TestEntity, Note];
    const entityRegistry = TestBed.inject(EntityRegistry);
    vi.spyOn(entityRegistry, "getEntityTypes").mockReturnValue(
      mockEntityTypes.map((x) => ({ key: x.ENTITY_TYPE, value: x })),
    );

    await recreateComponentWithData({
      label: "Attendance",
      dataType: "attendance",
      isArray: true,
    } as EntitySchemaField);
    await fixture.whenStable();

    component.attendanceParticipantTypesForm.setValue([TestEntity.ENTITY_TYPE]);
    await fixture.whenStable();

    expect(component.additionalForm.value).toEqual({
      participant: {
        dataType: "entity",
        additional: [TestEntity.ENTITY_TYPE],
      },
    });

    component.attendanceParticipantTypesForm.setValue([]);
    await fixture.whenStable();
    expect(component.additionalForm.value).toBeNull();
  });

  it("keeps the config of embedded attendance fields when the participant types change, except a selection filter for the previous types", async () => {
    const mockEntityTypes = [TestEntity, Note];
    const entityRegistry = TestBed.inject(EntityRegistry);
    vi.spyOn(entityRegistry, "getEntityTypes").mockReturnValue(
      mockEntityTypes.map((x) => ({ key: x.ENTITY_TYPE, value: x })),
    );
    await recreateComponentWithData({
      label: "Attendance",
      dataType: "attendance",
      isArray: true,
      additional: {
        participant: {
          dataType: "entity",
          additional: [TestEntity.ENTITY_TYPE],
          validators: {
            required: true,
            selectionCondition: { other: { $in: ["X"] } },
          },
          label: "Child",
        },
        remarks: { label: "Comments" },
      },
    } as EntitySchemaField);
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    component.attendanceParticipantTypesForm.setValue([Note.ENTITY_TYPE]);
    await fixture.whenStable();

    expect(component.additionalForm.value).toEqual({
      participant: {
        dataType: "entity",
        additional: [Note.ENTITY_TYPE],
        validators: { required: true },
        label: "Child",
      },
      remarks: { label: "Comments" },
    });
  });

  describe("predefined periods of a date range", () => {
    const customPeriods = [
      {
        label: "Project phase",
        endOffsets: [{ amount: 2, unit: "years" as const }],
      },
    ];

    async function findPeriodsCheckbox() {
      const checkboxes = await loader.getAllHarnesses(
        MatCheckboxHarness.with({ label: /Offer predefined periods/ }),
      );
      return checkboxes[0];
    }

    async function recreateDateRangeField(additional?: unknown) {
      await recreateComponentWithData({
        label: "Period",
        dataType: "date-range",
        additional,
      } as EntitySchemaField);
    }

    it.each([
      ["is not configured", undefined, true],
      ["is an empty list", [], false],
      ["is a list of periods", customPeriods, true],
    ])(
      "should show the predefined periods as offered=%3$s if 'additional' %s",
      async (_, additional, offered) => {
        await recreateDateRangeField(additional);

        expect(await (await findPeriodsCheckbox()).isChecked()).toBe(offered);
      },
    );

    it("should store an empty list as 'additional' for no predefined periods, and remove it for the default ones", async () => {
      await recreateDateRangeField();
      const checkbox = await findPeriodsCheckbox();

      await checkbox.uncheck();
      expect(dialogData.entitySchemaField.additional).toEqual([]);

      await checkbox.check();
      expect(dialogData.entitySchemaField.additional).toBeUndefined();
    });

    it("should offer the configured periods again when they are switched on after being off", async () => {
      await recreateDateRangeField(customPeriods);
      const checkbox = await findPeriodsCheckbox();

      await checkbox.uncheck();
      expect(dialogData.entitySchemaField.additional).toEqual([]);

      await checkbox.check();
      expect(dialogData.entitySchemaField.additional).toEqual(customPeriods);
    });

    it("should offer the option only for date range fields", async () => {
      await recreateComponentWithData({
        label: "Period",
        dataType: LongTextDatatype.dataType,
      } as EntitySchemaField);

      expect(await findPeriodsCheckbox()).toBeUndefined();
    });
  });

  it("should validate that label is unique", async () => {
    class TestEntityWithFields extends Entity {
      static override readonly ENTITY_TYPE = "TestEntityWithFields";
      static override readonly label = "Test Entity";
      static override readonly schema = new Map<string, EntitySchemaField>([
        ["field1", { id: "field1", label: "Existing Label 1" }],
        ["field2", { id: "field2", label: "Existing Label 2" }],
        ["field3", { id: "field3", label: "Another Field" }],
      ]);
    }

    await recreateComponentWithData(
      { label: "New Label", id: undefined } as EntitySchemaField,
      TestEntityWithFields,
    );
    await fixture.whenStable();

    const labelControl = component.schemaFieldsForm.get("label");

    labelControl.setValue("Unique New Label");
    await fixture.whenStable();
    expect(labelControl.errors).toBeNull();

    labelControl.setValue("Existing Label 1");
    await fixture.whenStable();
    expect(labelControl.errors).toEqual({
      uniqueProperty: { errorMessage: expect.any(String) },
    });

    labelControl.setValue("existing label 2");
    await fixture.whenStable();
    expect(labelControl.errors).toEqual({
      uniqueProperty: { errorMessage: expect.any(String) },
    });
  });

  it("should only allow the label of a hidden internal field, as visible ones are shown among the fields", async () => {
    class TestEntityWithInternalField extends Entity {
      static override readonly ENTITY_TYPE = "TestEntityWithInternalField";
      static override readonly label = "Test Entity";
      static override readonly schema = new Map<string, EntitySchemaField>([
        ["field1", { id: "field1", label: "Existing Label" }],
        [
          "created",
          {
            id: "created",
            label: "Created",
            internalField: "visible",
          },
        ],
        ["_rev", { id: "_rev", label: "Revision", internalField: "hidden" }],
      ]);
    }

    await recreateComponentWithData(
      { label: "Existing Label", id: undefined } as EntitySchemaField,
      TestEntityWithInternalField,
    );
    await fixture.whenStable();

    const labelControl = component.schemaFieldsForm.get("label");

    labelControl.setValue("Revision");
    await fixture.whenStable();
    expect(labelControl.errors).toBeNull();

    for (const takenLabel of ["Existing Label", "Created"]) {
      labelControl.setValue(takenLabel);
      await fixture.whenStable();
      expect(labelControl.errors).toEqual({
        uniqueProperty: { errorMessage: expect.any(String) },
      });
    }
  });

  it("should allow keeping the same label when editing existing field", async () => {
    class TestEntityWithFields extends Entity {
      static override readonly ENTITY_TYPE = "TestEntityWithFields";
      static override readonly label = "Test Entity";
      static override readonly schema = new Map<string, EntitySchemaField>([
        ["field1", { id: "field1", label: "Existing Label" }],
        ["field2", { id: "field2", label: "Another Label" }],
      ]);
    }

    await recreateComponentWithData(
      {
        id: "field1",
        label: "Existing Label",
      } as EntitySchemaField,
      TestEntityWithFields,
    );
    await fixture.whenStable();

    const labelControl = component.schemaFieldsForm.get("label");

    expect(labelControl.value).toBe("Existing Label");
    await fixture.whenStable();
    expect(labelControl.errors).toBeNull();

    labelControl.setValue("Another Label");
    await fixture.whenStable();
    expect(labelControl.errors).toEqual({
      uniqueProperty: { errorMessage: expect.any(String) },
    });
  });

  it("should reject a field ID that differs only in capitalization from an existing field ID", async () => {
    class TestEntityWithFields extends Entity {
      static override readonly ENTITY_TYPE = "TestEntityWithFields";
      static override readonly label = "Test Entity";
      static override readonly schema = new Map<string, EntitySchemaField>([
        ["testField", { id: "testField", label: "Test Field" }],
        ["otherField", { id: "otherField", label: "Other Field" }],
      ]);
    }

    await recreateComponentWithData(
      { label: "New Field", id: undefined } as EntitySchemaField,
      TestEntityWithFields,
    );
    await fixture.whenStable();

    component.fieldIdForm.setValue("brandNewField");
    await fixture.whenStable();
    expect(component.fieldIdForm.errors).toBeNull();

    component.fieldIdForm.setValue("testField");
    await fixture.whenStable();
    expect(component.fieldIdForm.errors).toEqual({
      uniqueProperty: { errorMessage: expect.any(String) },
    });

    component.fieldIdForm.setValue("TestField");
    await fixture.whenStable();
    expect(component.fieldIdForm.errors).toEqual({
      uniqueProperty: { errorMessage: expect.any(String) },
    });

    component.fieldIdForm.setValue("TESTFIELD");
    await fixture.whenStable();
    expect(component.fieldIdForm.errors).toEqual({
      uniqueProperty: { errorMessage: expect.any(String) },
    });
  });

  it("should reject a field ID starting with underscore", async () => {
    component.fieldIdForm.setValue("_invalid");
    await fixture.whenStable();
    expect(component.fieldIdForm.errors).toEqual({
      pattern: expect.anything(),
    });

    component.fieldIdForm.setValue("valid_id");
    await fixture.whenStable();
    expect(component.fieldIdForm.errors).toBeNull();
  });

  it.each([
    ["Basics", ""],
    ["Validation", "Phone"],
  ])(
    "shows the tab %s when Apply finds an invalid pattern and the label is '%s'",
    async (expectedTab, label) => {
      await recreateComponentWithData({
        id: "phone",
        label: "Phone",
        dataType: "string",
      });
      const tabs = await loader.getHarness(MatTabGroupHarness);
      await tabs.selectTab({ label: "Validation" });
      await (
        await loader.getHarness(
          MatSelectHarness.with({ ancestor: ".add-rule-field" }),
        )
      ).clickOptions({ text: "Pattern (Regex)" });
      // the setting of the rule is loaded when it is needed
      const patternInput = await vi.waitFor(() =>
        loader.getHarness(MatInputHarness.with({ ancestor: ".validator-row" })),
      );
      await patternInput.setValue("[a-z");
      await tabs.selectTab({ label: "Advanced Options" });
      component.schemaFieldsForm.get("label").setValue(label);

      await component.save();

      expect(await (await tabs.getSelectedTab()).getLabel()).toBe(expectedTab);
    },
  );

  describe("selection filter", () => {
    /** the filter is configured in the Validation tab, whose content is only displayed while it is open */
    async function openValidationTab() {
      const tabs = await loader.getHarness(MatTabGroupHarness);
      await tabs.selectTab({ label: "Validation" });
    }

    async function addRuleSelect() {
      await openValidationTab();
      return loader.getHarnessOrNull(
        MatSelectHarness.with({ ancestor: ".add-rule-field" }),
      );
    }

    async function offersSelectionFilter() {
      const select = await addRuleSelect();
      if (!select) {
        return false;
      }
      await select.open();
      return (await select.getOptions({ text: "Selection Filter" })).length > 0;
    }

    const entityRef: EntitySchemaField = {
      dataType: EntityDatatype.dataType,
      additional: TestEntity.ENTITY_TYPE,
    };

    it.each<[string, EntitySchemaField, boolean]>([
      ["a single record type", entityRef, true],
      [
        "a list of one record type",
        { ...entityRef, additional: [TestEntity.ENTITY_TYPE] },
        true,
      ],
      [
        "multiple record types",
        {
          ...entityRef,
          additional: [TestEntity.ENTITY_TYPE, Note.ENTITY_TYPE],
        },
        false,
      ],
      [
        "one record type, whatever its edit component",
        { ...entityRef, editComponent: "EditLegacyAttendance" },
        true,
      ],
      [
        "an attendance field (configured in the JSON config for now)",
        {
          dataType: AttendanceDatatype.dataType,
          additional: {
            participant: {
              dataType: "entity",
              additional: [TestEntity.ENTITY_TYPE],
            },
          },
        },
        false,
      ],
      [
        "no record type (text field)",
        { dataType: StringDatatype.dataType },
        false,
      ],
    ])(
      "offers the selection filter only for fields referencing exactly one record type (%s)",
      async (_, field, expectedOffered) => {
        await recreateComponentWithData({ label: "ref", ...field });

        expect(await offersSelectionFilter()).toBe(expectedOffered);
      },
    );

    it.each<[string, string | string[]]>([
      ["a single record type", TestEntity.ENTITY_TYPE],
      ["a list of one record type", [TestEntity.ENTITY_TYPE]],
    ])(
      "keeps the condition when the form is opened (%s)",
      async (_, additional) => {
        const condition = { other: { $in: ["X"] } };
        await recreateComponentWithData({
          label: "ref",
          dataType: EntityDatatype.dataType,
          additional,
          validators: { selectionCondition: condition },
        } as EntitySchemaField);
        await new Promise((resolve) => setTimeout(resolve));
        await fixture.whenStable();

        expect(dialogData.entitySchemaField.validators).toEqual({
          selectionCondition: condition,
        });
      },
    );

    describe("when the target of the field changes", () => {
      const condition = { other: { $in: ["X"] } };

      beforeEach(async () => {
        await recreateComponentWithData({
          label: "ref",
          dataType: EntityDatatype.dataType,
          additional: TestEntity.ENTITY_TYPE,
          validators: { required: true, selectionCondition: condition },
        } as EntitySchemaField);
      });

      async function settle() {
        fixture.detectChanges();
        await fixture.whenStable();
      }

      it.each<[string, (c: AdminEntityFieldComponent) => void]>([
        [
          "to another record type",
          (c) => c.additionalForm.setValue(Note.ENTITY_TYPE),
        ],
        [
          "to several record types",
          (c) =>
            c.additionalForm.setValue([
              TestEntity.ENTITY_TYPE,
              Note.ENTITY_TYPE,
            ]),
        ],
        [
          "to a data type without records",
          (c) =>
            c.schemaFieldsForm
              .get("dataType")
              .setValue(StringDatatype.dataType),
        ],
      ])(
        "clears the condition, but not the other validators, when switching %s",
        async (_, change) => {
          await openValidationTab();
          change(component);
          await settle();

          expect(dialogData.entitySchemaField.validators).toEqual({
            required: true,
          });

          // the validator settings do not bring the condition back with their next change
          const validatorSettings = fixture.debugElement.query(
            By.directive(ConfigureEntityFieldValidatorComponent),
          ).componentInstance as ConfigureEntityFieldValidatorComponent;
          validatorSettings.validatorForm().get("required").setValue(false);
          await settle();

          expect(dialogData.entitySchemaField.validators).toEqual({});
        },
      );

      it("keeps the condition when only switching between single and multi mode of the same record type", async () => {
        await component.onEntityAdditionalSelectionModeChange({
          checked: true,
          source: { checked: true },
        } as any);
        await settle();

        expect(component.additionalForm.value).toEqual([
          TestEntity.ENTITY_TYPE,
        ]);
        expect(dialogData.entitySchemaField.validators).toEqual({
          required: true,
          selectionCondition: condition,
        });
      });
    });

    it("filters the referenced records, comparing with fields of the record being edited", async () => {
      await recreateComponentWithData(
        {
          label: "ref",
          dataType: EntityDatatype.dataType,
          additional: TestEntity.ENTITY_TYPE,
        } as EntitySchemaField,
        Note,
      );
      await (await addRuleSelect()).clickOptions({ text: "Selection Filter" });
      const findButton = () =>
        fixture.debugElement
          .queryAll(By.directive(AdminDisplayConditionButtonComponent))
          .map(
            (el) =>
              el.componentInstance as AdminDisplayConditionButtonComponent,
          )
          .find((b) => !!b.currentRecordType());
      // the setting of the rule is loaded when it is needed
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(findButton()).toBeDefined();
      });
      const button = findButton();

      expect(button.entityType()).toBe(TestEntity);
      expect(button.currentRecordType()).toBe(Note);

      const condition = { other: { $in: ["$current_record.other"] } };
      button.conditionChange.emit(condition);

      expect(dialogData.entitySchemaField.validators).toEqual({
        selectionCondition: condition,
      });
    });
  });
  describe("multi-lingual config", () => {
    const TRANSLATIONS = { "en-US": "Name", de: "Vorname" };

    it("should keep configured translations when other settings are edited afterwards", async () => {
      await recreateComponentWithData({
        id: "name",
        label: "Name",
        dataType: "string",
      } as EntitySchemaField);

      // the translatable input writes the full value (all languages) to the control
      component.schemaFieldsForm.get("label").setValue(TRANSLATIONS);
      await fixture.whenStable();

      // editing any other setting writes the whole form back onto the schema
      // field - the translations must not be lost by that
      component.schemaFieldsForm
        .get("description")
        .setValue("Some description");
      await fixture.whenStable();

      await component.save();

      expect(dialogData.entitySchemaField.label).toEqual(TRANSLATIONS);
      expect(dialogData.entitySchemaField.description).toBe("Some description");
    });

    it("should show the text of the active language outside the form field", async () => {
      await recreateComponentWithData({
        id: "name",
        label: "Name",
        dataType: "string",
      } as EntitySchemaField);

      component.schemaFieldsForm.get("label").setValue(TRANSLATIONS);
      await fixture.whenStable();

      // tests run in the default language
      expect(component.resolvedLabel()).toBe("Name");
    });

    it("should show the active language's text already when the dialog opens", async () => {
      await recreateComponentWithData({
        id: "name",
        label: TRANSLATIONS,
        dataType: "string",
      } as unknown as EntitySchemaField);

      expect(component.resolvedLabel()).toBe("Name");
    });

    it("should generate the field id from the text, not from a translation map", async () => {
      await recreateComponentWithData({
        dataType: "string",
      } as EntitySchemaField);

      component.schemaFieldsForm
        .get("label")
        .setValue({ "en-US": "My New Field", de: "Mein neues Feld" });
      await fixture.whenStable();

      expect(component.fieldIdForm.value).toBe(
        generateIdFromLabel("My New Field"),
      );
    });
  });

  describe("reopening a field that was applied but not saved yet", () => {
    /** the config document still holds the field as it was before this page was edited */
    function mockSavedLabel(saved: TranslatableText | undefined) {
      vi.spyOn(
        TestBed.inject(EntityConfigService),
        "getRawEntityConfig",
      ).mockReturnValue({ attributes: { name: { label: saved } } } as any);
    }

    it.each<{
      invariant: string;
      saved: TranslatableText | undefined;
      inMemory: TranslatableText;
      expected: TranslatableText;
    }>([
      {
        invariant: "the text that was applied, not the saved one",
        saved: "Old label",
        inMemory: "New label",
        expected: "New label",
      },
      {
        invariant: "the translations that were applied, not the saved ones",
        saved: { "en-US": "Name", de: "Vorname" },
        inMemory: { "en-US": "Full name", de: "Vorname" },
        expected: { "en-US": "Full name", de: "Vorname" },
      },
      {
        invariant: "all saved translations while their text is unchanged",
        saved: { "en-US": "Name", de: "Vorname" },
        inMemory: "Name",
        expected: { "en-US": "Name", de: "Vorname" },
      },
      {
        invariant: "only the active language updated once its text was edited",
        saved: { "en-US": "Name", de: "Vorname" },
        inMemory: "Full name",
        expected: { "en-US": "Full name", de: "Vorname" },
      },
      {
        invariant: "the applied text for a field that is not saved yet",
        saved: undefined,
        inMemory: "New label",
        expected: "New label",
      },
    ])("should show $invariant", async ({ saved, inMemory, expected }) => {
      mockSavedLabel(saved);

      await recreateComponentWithData({
        id: "name",
        label: inMemory,
        dataType: "string",
      } as unknown as EntitySchemaField);

      expect(component.schemaFieldsForm.get("label").value).toEqual(expected);
    });

    it("should not revert the applied label when applying other changes", async () => {
      mockSavedLabel("Old label");
      await recreateComponentWithData({
        id: "name",
        label: "New label",
        dataType: "string",
      } as EntitySchemaField);

      // any change writes the whole form back onto the schema field
      component.schemaFieldsForm
        .get("description")
        .setValue("Some description");
      await fixture.whenStable();
      await component.save();

      expect(dialogData.entitySchemaField.label).toBe("New label");
    });
  });

  describe("editing a field only for one view (e.g. a public form)", () => {
    it.each<{
      invariant: string;
      localLabel: TranslatableText | undefined;
      expected: TranslatableText;
    }>([
      {
        invariant: "all translations of a label inherited from the entity type",
        localLabel: undefined,
        expected: { "en-US": "Name", de: "Vorname" },
      },
      {
        invariant: "a label of the view's own field config unchanged",
        localLabel: { "en-US": "Your name", de: "Ihr Name" },
        expected: { "en-US": "Your name", de: "Ihr Name" },
      },
    ])("should keep $invariant", async ({ localLabel, expected }) => {
      vi.spyOn(
        TestBed.inject(EntityConfigService),
        "getRawEntityConfig",
      ).mockReturnValue({
        attributes: { name: { label: { "en-US": "Name", de: "Vorname" } } },
      } as any);
      dialogData.overwriteLocally = true;

      // the form builder passes the runtime schema field (resolved) merged with the view's own config
      const runtimeField = TestEntity.schema.get("name");
      await recreateComponentWithData({
        ...runtimeField,
        ...(localLabel ? { label: localLabel } : {}),
        id: "name",
      } as EntitySchemaField);

      expect(component.schemaFieldsForm.get("label").value).toEqual(expected);
    });
  });
});
