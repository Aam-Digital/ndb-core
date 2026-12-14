import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ConditionsEditorComponent } from "./conditions-editor.component";
import { EntitySchemaService } from "app/core/entity/schema/entity-schema.service";
import { MatDialog } from "@angular/material/dialog";
import { MockedTestingModule } from "app/utils/mocked-testing.module";
import { By } from "@angular/platform-browser";
import { of } from "rxjs";
import { JsonEditorDialogComponent } from "app/core/admin/json-editor/json-editor-dialog/json-editor-dialog.component";
import { Entity } from "app/core/entity/model/entity";
import { DatabaseEntity } from "app/core/entity/database-entity.decorator";
import { DatabaseField } from "app/core/entity/database-field.decorator";
import { SchemaEmbedDatatype } from "app/core/basic-datatypes/schema-embed/schema-embed.datatype";
import { EntityFieldSelectComponent } from "app/core/entity/entity-field-select/entity-field-select.component";
import { DefaultDatatype } from "app/core/entity/default-datatype/default.datatype";

@DatabaseEntity("ConditionsEditorTestEntity")
class ConditionsEditorTestEntity extends Entity {
  @DatabaseField()
  name: string;
  @DatabaseField({
    dataType: "configurable-enum",
    additional: "genders",
    isArray: true,
  })
  gender: string[];
  @DatabaseField({
    dataType: "configurable-enum",
    additional: "genders",
  })
  genderSingle: string;
  @DatabaseField({
    label: "Responsible",
    dataType: "entity",
    additional: "ConditionsEditorProfileTestEntity",
  })
  responsible: string;
}

@DatabaseEntity("ConditionsEditorProfileTestEntity")
class ConditionsEditorProfileTestEntity extends Entity {
  @DatabaseField({
    label: "Projects",
    dataType: "entity",
    additional: "ConditionsEditorTestEntity",
    isArray: true,
  })
  projects: string[];
}

@DatabaseEntity("ConditionsEditorRecordTestEntity")
class ConditionsEditorRecordTestEntity extends Entity {
  @DatabaseField({ label: "Record name" })
  recordName: string;
  @DatabaseField({ label: "Record names", isArray: true })
  recordNames: string[];
  @DatabaseField({
    label: "Record gender",
    dataType: "configurable-enum",
    additional: "genders",
  })
  recordGender: string;
  @DatabaseField({
    label: "Parent",
    dataType: "entity",
    additional: "ConditionsEditorRecordTestEntity",
  })
  parent: string;
  @DatabaseField({
    label: "Items",
    dataType: "entity",
    additional: "ConditionsEditorTestEntity",
    isArray: true,
  })
  items: string[];
  @DatabaseField({
    label: "Related",
    dataType: "entity",
    additional: [
      "ConditionsEditorRecordTestEntity",
      "ConditionsEditorTestEntity",
    ],
  })
  related: string;
}

/** a dropdown field offers options, other fields of the test entities do not */
const datatypeStub = (dataType?: string) =>
  Object.assign(new DefaultDatatype(), {
    offersOptions: dataType === "configurable-enum",
  });

describe("ConditionsEditorComponent", () => {
  let component: ConditionsEditorComponent;
  let fixture: ComponentFixture<ConditionsEditorComponent>;
  let mockEntitySchemaService: any;
  let mockDialog: any;

  beforeEach(async () => {
    mockEntitySchemaService = {
      valueToEntityFormat: vi
        .fn()
        .mockName("EntitySchemaService.valueToEntityFormat"),
      valueToDatabaseFormat: vi
        .fn()
        .mockName("EntitySchemaService.valueToDatabaseFormat"),
      getComponent: vi.fn().mockName("EntitySchemaService.getComponent"),
      getDatatypeOrDefault: vi
        .fn()
        .mockName("EntitySchemaService.getDatatypeOrDefault")
        .mockImplementation(datatypeStub),
    };
    mockDialog = {
      open: vi.fn().mockName("MatDialog.open"),
    };

    await TestBed.configureTestingModule({
      imports: [ConditionsEditorComponent, MockedTestingModule.withState()],
      providers: [
        { provide: EntitySchemaService, useValue: mockEntitySchemaService },
        { provide: MatDialog, useValue: mockDialog },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ConditionsEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput(
      "entityConstructor",
      ConditionsEditorTestEntity,
    );
    component.conditions = { $or: [] };
    mockEntitySchemaService.getComponent.mockImplementation(
      (fieldConfig: { dataType?: string }) =>
        fieldConfig?.dataType === "configurable-enum"
          ? "EditConfigurableEnum"
          : "test-component",
    );
    fixture.detectChanges();
  });

  it("should initialize with empty conditions", () => {
    expect(component.conditionsArray()).toEqual([]);
  });

  it("should add a new condition", () => {
    component.addCondition();
    expect(component.conditionsArray().length).toBe(1);
    expect(component.conditionsArray()[0]).toEqual({});
  });

  it("should delete a condition", () => {
    component.conditions = { $or: [{ name: "Test" }] };
    component.ngOnInit();
    expect(component.conditionsArray().length).toBe(1);

    component.deleteCondition(0);
    expect(component.conditionsArray().length).toBe(0);
  });

  it("should emit {} when the last condition is deleted", () => {
    component.conditions = { $or: [{ name: "Test" }] };
    component.ngOnInit();
    vi.spyOn(component.conditionsChange, "emit");

    component.deleteCondition(0);

    expect(component.conditionsChange.emit).toHaveBeenCalledWith({});
  });

  it("should emit the built conditions when a row is completed", () => {
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue("John");
    component.addCondition();
    component.onConditionFieldChange(0, "name");
    vi.spyOn(component.conditionsChange, "emit");

    component.conditionFormControls.get("0").setValue("John");

    expect(component.conditionsChange.emit).toHaveBeenCalledWith({
      name: "John",
    });
  });

  it("should keep its rows when the parent binds the emitted condition back in", () => {
    // inline consumers store what the editor emits and pass it straight back as the input
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue("John");
    component.conditionsChange.subscribe(
      (emitted) => (component.conditions = emitted),
    );
    component.addCondition();
    component.onConditionFieldChange(0, "name");
    component.conditionFormControls.get("0").setValue("John");

    component.addCondition();

    expect(component.conditionsArray()).toEqual([{ name: "John" }, {}]);
  });

  it("should leave an incomplete row out of the emitted conditions", () => {
    vi.spyOn(component.conditionsChange, "emit");

    component.addCondition();

    expect(component.conditionsChange.emit).toHaveBeenCalledWith({});
    expect(component.conditionsArray()).toEqual([{}]);
  });

  it("should leave a negated row without a value out of the emitted conditions", () => {
    component.addCondition();
    component.onConditionFieldChange(0, "name");
    vi.spyOn(component.conditionsChange, "emit");

    component.setNegated(0, true);

    expect(component.conditionsChange.emit).toHaveBeenLastCalledWith({});
  });

  it("should leave a multi-select row out of the emitted conditions once it is cleared", () => {
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue(["X"]);
    component.addCondition();
    component.onConditionFieldChange(0, "gender");
    const formControl = component.conditionFormControls.get("0");
    formControl.setValue(["X"]);
    vi.spyOn(component.conditionsChange, "emit");

    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue([]);
    formControl.setValue([]);

    expect(component.conditionsChange.emit).toHaveBeenLastCalledWith({});
  });

  it("should handle condition field change", () => {
    component.addCondition();
    const fieldConfig = component.entityConstructor().schema.get("name");

    component.onConditionFieldChange(0, "name");

    expect(component.conditionsArray()[0]).toEqual({ name: null });
    expect(mockEntitySchemaService.getComponent).toHaveBeenCalledWith(
      fieldConfig,
      "edit",
    );
  });

  it("should open JSON editor dialog", () => {
    const dialogRef = {
      afterClosed: vi.fn().mockName("MatDialogRef.afterClosed"),
    };
    dialogRef.afterClosed.mockReturnValue({ subscribe: () => {} } as any);
    mockDialog.open.mockReturnValue(dialogRef);

    component.openJsonEditor();

    expect(mockDialog.open).toHaveBeenCalled();
  });

  it("should rebuild form configs on init with existing conditions", () => {
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue("Test Value");

    component.conditions = { $or: [{ name: "Test" }] };
    component.ngOnInit();

    expect(component.conditionFormFieldConfigs.size).toBe(1);
    expect(component.conditionFormControls.size).toBe(1);
  });

  it("should wrap array field values in $elemMatch", () => {
    component.addCondition();
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue(["X"]);

    component.onConditionFieldChange(0, "gender");

    const formControl = component.conditionFormControls.get("0");
    formControl.setValue(["X"]);

    expect(component.conditionsArray()[0]).toEqual({
      gender: { $elemMatch: { $in: ["X"] } },
    });
  });

  it("should extract value from $elemMatch when loading array field conditions", () => {
    mockEntitySchemaService.valueToEntityFormat.mockImplementation(
      (val) => val || [],
    );

    component.conditions = {
      $or: [{ gender: { $elemMatch: { $in: ["X"] } } }],
    };
    component.ngOnInit();

    expect(mockEntitySchemaService.valueToEntityFormat).toHaveBeenCalledWith(
      ["X"],
      expect.objectContaining({ isArray: true }),
    );
  });

  it("should handle non-array fields normally", () => {
    component.addCondition();
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue("John");

    component.onConditionFieldChange(0, "name");

    const formControl = component.conditionFormControls.get("0");
    formControl.setValue("John");

    expect(component.conditionsArray()[0]).toEqual({ name: "John" });
  });

  it("should wrap non-array enum field multi-selection in $in", () => {
    component.addCondition();
    mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
    mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue(["X", "Y"]);

    component.onConditionFieldChange(0, "genderSingle");

    const formControl = component.conditionFormControls.get("0");
    formControl.setValue(["X", "Y"]);

    expect(component.conditionsArray()[0]).toEqual({
      genderSingle: { $in: ["X", "Y"] },
    });
  });

  it("should extract value from $in when loading non-array enum field conditions", () => {
    mockEntitySchemaService.valueToEntityFormat.mockImplementation(
      (val) => val || [],
    );

    component.conditions = {
      $or: [{ genderSingle: { $in: ["X"] } }],
    };
    component.ngOnInit();

    expect(mockEntitySchemaService.valueToEntityFormat).toHaveBeenCalledWith(
      ["X"],
      expect.objectContaining({
        isArray: true,
        dataType: "configurable-enum",
      }),
    );
  });

  describe("negation", () => {
    it("should wrap a row's fragment in $not when set to negated", () => {
      component.conditions = { $or: [{ name: "Ann" }] };
      component.ngOnInit();

      component.setNegated(0, true);

      expect(component.conditionsArray()[0]).toEqual({
        name: { $not: { $eq: "Ann" } },
      });
      expect(component.isNegated(0)).toBe(true);
    });

    it("should unwrap the fragment when set back to positive", () => {
      component.conditions = { $or: [{ name: { $not: { $eq: "Ann" } } }] };
      component.ngOnInit();

      component.setNegated(0, false);

      expect(component.conditionsArray()[0]).toEqual({ name: { $eq: "Ann" } });
      expect(component.isNegated(0)).toBe(false);
    });

    it("should keep the negation when the value changes", () => {
      mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
      mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue("Bob");

      component.conditions = { $or: [{ name: { $not: { $eq: "Ann" } } }] };
      component.ngOnInit();

      component.conditionFormControls.get("0").setValue("Bob");

      expect(component.conditionsArray()[0]).toEqual({
        name: { $not: { $eq: "Bob" } },
      });
    });

    it("should keep the negation around an array field's $elemMatch", () => {
      mockEntitySchemaService.valueToEntityFormat.mockReturnValue(null);
      mockEntitySchemaService.valueToDatabaseFormat.mockReturnValue(["X"]);

      component.conditions = {
        $or: [{ gender: { $not: { $elemMatch: { $in: ["Y"] } } } }],
      };
      component.ngOnInit();

      component.conditionFormControls.get("0").setValue(["X"]);

      expect(component.conditionsArray()[0]).toEqual({
        gender: { $not: { $elemMatch: { $in: ["X"] } } },
      });
    });

    it("should edit the value inside a negated fragment, not the wrapper", () => {
      mockEntitySchemaService.valueToEntityFormat.mockImplementation(
        (val) => val ?? [],
      );

      component.conditions = {
        $or: [{ gender: { $not: { $elemMatch: { $in: ["X"] } } } }],
      };
      component.ngOnInit();

      expect(mockEntitySchemaService.valueToEntityFormat).toHaveBeenCalledWith(
        ["X"],
        expect.objectContaining({ isArray: true }),
      );
    });

    it("should show the plain value inside a negated fragment, not the $eq wrapper", () => {
      // negate() expresses a plain value as $eq, which the value control cannot render
      mockEntitySchemaService.valueToEntityFormat.mockImplementation((v) => v);

      component.conditions = { $or: [{ name: { $not: { $eq: "Ann" } } }] };
      component.ngOnInit();

      expect(component.conditionFormControls.get("0").value).toBe("Ann");
    });

    it("should reset the negation when the row's field changes", () => {
      component.conditions = { $or: [{ name: { $not: { $eq: "Ann" } } }] };
      component.ngOnInit();

      component.onConditionFieldChange(0, "genderSingle");

      expect(component.isNegated(0)).toBe(false);
      expect(component.conditionsArray()[0]).toEqual({ genderSingle: null });
    });
  });

  it("treats a placeholder as plain value if no current record type is given", () => {
    component.conditions = { $or: [{ name: "$current_record.recordName" }] };
    component.ngOnInit();

    expect(component.isReferenceRow(0)).toBe(false);
  });

  describe("comparing with a field of the current record", () => {
    beforeEach(() => {
      fixture.componentRef.setInput(
        "currentRecordType",
        ConditionsEditorRecordTestEntity,
      );
    });

    function compareRowWithRecordField(field: string, recordField: string) {
      component.conditions = { $or: [{ [field]: null }] };
      component.ngOnInit();
      component.setCompareMode(0, "record");
      component.onReferencedFieldChange(0, recordField);
    }

    it.each([
      [
        "a text field as plain value",
        "name",
        "recordName",
        { name: "$current_record.recordName" },
      ],
      [
        "a text field with a multi-value field of the record in an $in list",
        "name",
        "recordNames",
        { name: { $in: ["$current_record.recordNames"] } },
      ],
      [
        "a dropdown field in an $in list",
        "genderSingle",
        "recordGender",
        { genderSingle: { $in: ["$current_record.recordGender"] } },
      ],
      [
        "a multi-value field in an $elemMatch.$in list",
        "gender",
        "recordGender",
        { gender: { $elemMatch: { $in: ["$current_record.recordGender"] } } },
      ],
      [
        "a text field with a multi-value field of a linked record in an $in list",
        "name",
        "parent.recordNames",
        { name: { $in: ["$current_record.parent.recordNames"] } },
      ],
      [
        "the record itself with the records linked in a field of a linked record",
        "_id",
        "parent.items",
        { _id: { $in: ["$current_record.parent.items"] } },
      ],
    ])("saves the comparison of %s", (_, field, recordField, expected) => {
      compareRowWithRecordField(field, recordField);

      expect(component.conditionsArray()[0]).toEqual(expected);
      expect(component.rowReferences()[0].referencedField).toBe(recordField);
    });

    it("offers the fields of the records linked in a field with a single record type", () => {
      const offered = component.linkedRecordFields();

      expect(offered).toContainEqual(
        expect.objectContaining({
          id: "parent.recordNames",
          label: "Parent › Record names",
        }),
      );
      // a link to several record types has no single set of fields
      expect(offered.filter(({ id }) => id.startsWith("related."))).toEqual([]);
    });

    it("keeps 'is not' when the compared record field changes", () => {
      compareRowWithRecordField("genderSingle", "recordGender");
      component.setNegated(0, true);

      component.onReferencedFieldChange(0, "otherGender");

      expect(component.conditionsArray()[0]).toEqual({
        genderSingle: { $not: { $in: ["$current_record.otherGender"] } },
      });
    });

    it("recognizes a saved comparison without loading the placeholder as a value", () => {
      component.conditions = {
        $or: [
          { genderSingle: { $not: { $in: ["$current_record.recordGender"] } } },
        ],
      };
      component.ngOnInit();

      expect(component.isReferenceRow(0)).toBe(true);
      expect(component.rowReferences()[0].referencedField).toBe("recordGender");
      expect(component.isNegated(0)).toBe(true);
      expect(
        mockEntitySchemaService.valueToEntityFormat,
      ).not.toHaveBeenCalledWith(
        ["$current_record.recordGender"],
        expect.anything(),
      );
    });

    it.each([
      [
        "genderSingle",
        "the same dropdown options",
        "configurable-enum",
        "genders",
        false,
      ],
      [
        "genderSingle",
        "other dropdown options",
        "configurable-enum",
        "other-enum",
        true,
      ],
      ["genderSingle", "another data type", "string", undefined, true],
      [
        "_id",
        "a link to the record type of the condition",
        "entity",
        "ConditionsEditorTestEntity",
        false,
      ],
      [
        "_id",
        "a link to another record type",
        "entity",
        "ConditionsEditorRecordTestEntity",
        true,
      ],
      ["_id", "a field of another data type", "string", undefined, true],
    ])(
      "offers only record fields with values comparable to %s (%s)",
      (field, _, dataType, additional, expectedHidden) => {
        component.conditions = { $or: [{ [field]: null }] };
        component.ngOnInit();
        component.setCompareMode(0, "record");
        const hideOption = component.referenceFieldFilters.get("0");

        expect(hideOption({ id: "x", dataType, additional })).toBe(
          expectedHidden,
        );
      },
    );

    /** the labels a field select of the first row offers (0: the row's field, 1: the compared field) */
    function offeredLabels(fieldSelectIndex: number): string[] {
      fixture.detectChanges();
      const fieldSelect = fixture.debugElement.queryAll(
        By.directive(EntityFieldSelectComponent),
      )[fieldSelectIndex].componentInstance as EntityFieldSelectComponent;
      fieldSelect.autocompleteForm.setValue("");
      return fieldSelect.autocompleteOptions().map((o) => o.asString);
    }

    it("offers the record itself (_id) as field of a row", () => {
      component.conditions = { $or: [{ name: null }] };
      component.ngOnInit();

      expect(offeredLabels(0)).toContain("ID (internal unique ID)");
    });

    it("offers the fields of the edited record before those of its linked records", () => {
      compareRowWithRecordField("name", "recordName");

      const offered = offeredLabels(1);

      expect(offered).toContain("Parent › Record name");
      expect(offered.indexOf("Record name")).toBeGreaterThanOrEqual(0);
      expect(offered.indexOf("Record name")).toBeLessThan(
        offered.indexOf("Parent › Record name"),
      );
    });

    it("clears the comparison when switching back to a fixed value", () => {
      compareRowWithRecordField("genderSingle", "recordGender");

      component.setCompareMode(0, "value");

      expect(component.isReferenceRow(0)).toBe(false);
      expect(component.conditionsArray()[0]).toEqual({ genderSingle: null });
    });

    it("switches a row to a field of the edited record with the mode buttons in its value field", () => {
      component.conditions = { $or: [{ name: null }] };
      component.ngOnInit();
      fixture.detectChanges();

      const modeButton = fixture.debugElement
        .queryAll(By.css("button"))
        .find(
          (b) =>
            b.nativeElement.getAttribute("aria-label") ===
            "a field of the edited record",
        );
      expect(modeButton).toBeTruthy();
      modeButton.nativeElement.click();
      fixture.detectChanges();

      expect(component.isReferenceRow(0)).toBe(true);
      expect(fixture.nativeElement.textContent).toContain(
        "Field of the edited record",
      );
    });

    it("keeps 'is not' when switching between a fixed value and a field of the edited record", () => {
      component.conditions = {
        $or: [{ genderSingle: { $not: { $in: ["M"] } } }],
      };
      component.ngOnInit();
      const emit = vi.spyOn(component.conditionsChange, "emit");

      component.setCompareMode(0, "record");

      expect(component.isNegated(0)).toBe(true);
      // the row is not complete yet, so it must not be stored (as "is not empty")
      expect(emit).toHaveBeenLastCalledWith({});

      component.onReferencedFieldChange(0, "recordGender");
      expect(component.conditionsArray()[0]).toEqual({
        genderSingle: { $not: { $in: ["$current_record.recordGender"] } },
      });

      component.setCompareMode(0, "value");
      expect(component.isNegated(0)).toBe(true);
    });
  });

  describe("comparing with a field of the current user", () => {
    beforeEach(() => {
      ConditionsEditorProfileTestEntity.enableUserAccounts = true;
      fixture.componentRef.setInput(
        "currentRecordType",
        ConditionsEditorRecordTestEntity,
      );
    });

    afterEach(() => {
      ConditionsEditorProfileTestEntity.enableUserAccounts = undefined;
      ConditionsEditorRecordTestEntity.enableUserAccounts = undefined;
    });

    it("offers the user itself for a field linking to one of several user profile types", () => {
      ConditionsEditorRecordTestEntity.enableUserAccounts = true;
      component.conditions = { $or: [{ responsible: null }] };
      component.ngOnInit();
      component.setCompareMode(0, "user");
      const hideOption = component.referenceFieldFilters.get("0");
      const [userItself] = component.userFieldOptions();

      expect(userItself.additional).toEqual(
        expect.arrayContaining([
          "ConditionsEditorProfileTestEntity",
          "ConditionsEditorRecordTestEntity",
        ]),
      );
      expect(hideOption(userItself)).toBe(false);
      expect(hideOption({ ...userItself, additional: ["Other"] })).toBe(true);
    });

    it.each([
      [
        "the records linked in a field of the user",
        "_id",
        "projects",
        { _id: { $in: ["$current_user.projects"] } },
      ],
      [
        "the user itself",
        "responsible",
        "_id",
        { responsible: "$current_user" },
      ],
    ])("saves the comparison with %s", (_, field, userField, expected) => {
      component.conditions = { $or: [{ [field]: null }] };
      component.ngOnInit();
      component.setCompareMode(0, "user");
      component.onReferencedFieldChange(0, userField);

      expect(component.conditionsArray()[0]).toEqual(expected);
      expect(component.rowReferences()[0]).toEqual({
        mode: "user",
        referencedField: userField,
      });
    });

    it("recognizes a saved comparison with the user", () => {
      component.conditions = {
        $or: [{ _id: { $not: { $in: ["$current_user.projects"] } } }],
      };
      component.ngOnInit();

      expect(component.rowReferences()[0]).toEqual({
        mode: "user",
        referencedField: "projects",
      });
      expect(component.isNegated(0)).toBe(true);
    });

    it("removes the compared field of a row when it is cleared, keeping the mode and the negation", () => {
      component.conditions = {
        $or: [{ _id: { $not: { $in: ["$current_user.projects"] } } }],
      };
      component.ngOnInit();
      vi.spyOn(component.conditionsChange, "emit");

      component.onReferencedFieldChange(0, undefined);

      expect(component.rowReferences()[0]).toEqual({ mode: "user" });
      expect(component.isNegated(0)).toBe(true);
      expect(component.conditionsChange.emit).toHaveBeenCalledWith({});
    });

    it("offers the user itself and the fields of the user profile types", () => {
      const [user, ...fields] = component.userFieldOptions();

      expect(user).toEqual(
        expect.objectContaining({
          id: "_id",
          dataType: "entity",
          additional: expect.arrayContaining([
            "ConditionsEditorProfileTestEntity",
          ]),
        }),
      );
      expect(fields).toContainEqual(
        expect.objectContaining({ id: "projects", label: "Projects" }),
      );
      expect(fields.map(({ id }) => id)).not.toContain("_id");
    });

    it("switches a row to a field of the current user with the mode buttons in its value field", () => {
      component.conditions = { $or: [{ name: null }] };
      component.ngOnInit();
      fixture.detectChanges();

      fixture.debugElement
        .queryAll(By.css("button"))
        .find(
          (b) =>
            b.nativeElement.getAttribute("aria-label") ===
            "a field of the current user",
        )
        .nativeElement.click();
      fixture.detectChanges();

      expect(component.rowReferences()[0].mode).toBe("user");
      expect(fixture.nativeElement.textContent).toContain(
        "Field of the current user",
      );
    });
  });

  describe("combinator", () => {
    it("should default a new condition to all", () => {
      expect(component.combinator()).toBe("all");
    });

    it("should take the combinator from the stored condition", () => {
      component.conditions = { $or: [{ name: "Test" }] };
      component.ngOnInit();
      expect(component.combinator()).toBe("any");

      component.conditions = { $and: [{ name: "A" }, { name: "B" }] };
      component.ngOnInit();
      expect(component.combinator()).toBe("all");
    });

    it("should read a flat condition as all instead of turning it into or", () => {
      component.conditions = { name: "Test", genderSingle: "X" };
      component.ngOnInit();

      expect(component.combinator()).toBe("all");
      expect(component.conditionsArray()).toEqual([
        { name: "Test" },
        { genderSingle: "X" },
      ]);
    });

    it("should emit the rows in the shape of the chosen combinator", () => {
      component.conditions = { $or: [{ name: "A" }, { genderSingle: "X" }] };
      component.ngOnInit();
      const emit = vi.spyOn(component.conditionsChange, "emit");

      component.setCombinator("all");
      expect(emit).toHaveBeenLastCalledWith({ name: "A", genderSingle: "X" });

      component.setCombinator("any");
      expect(emit).toHaveBeenLastCalledWith({
        $or: [{ name: "A" }, { genderSingle: "X" }],
      });
    });

    it("should use $and for all when a field repeats", () => {
      component.conditions = { $or: [{ name: "A" }, { name: "B" }] };
      component.ngOnInit();
      const emit = vi.spyOn(component.conditionsChange, "emit");

      component.setCombinator("all");

      expect(emit).toHaveBeenLastCalledWith({
        $and: [{ name: "A" }, { name: "B" }],
      });
    });

    it("should switch the combinator from the toggle", () => {
      component.conditions = { $or: [{ name: "A" }] };
      component.ngOnInit();
      fixture.detectChanges();

      const buttons = fixture.debugElement.queryAll(
        By.css("mat-button-toggle button"),
      );
      buttons[1].nativeElement.click();

      expect(component.combinator()).toBe("all");
    });

    it("should disable the toggle together with the editor", () => {
      fixture.componentRef.setInput("disabled", true);
      fixture.detectChanges();

      const group = fixture.debugElement.query(
        By.css("mat-button-toggle-group"),
      );
      expect(group.componentInstance.disabled).toBe(true);
    });

    it("should show the stored shape in the JSON editor", () => {
      component.conditions = { $or: [{ name: "A" }, {}] };
      component.ngOnInit();
      mockDialog.open.mockReturnValue({ afterClosed: () => of(undefined) });

      component.openJsonEditor();

      expect(mockDialog.open).toHaveBeenCalledWith(JsonEditorDialogComponent, {
        data: { value: { $or: [{ name: "A" }] }, closeButton: true },
      });
    });

    it("should read the combinator and rows from the JSON editor's result", () => {
      mockDialog.open.mockReturnValue({
        afterClosed: () => of({ $and: [{ name: "A" }, { name: "B" }] }),
      });
      const emit = vi.spyOn(component.conditionsChange, "emit");

      component.openJsonEditor();

      expect(component.combinator()).toBe("all");
      expect(component.conditionsArray()).toEqual([
        { name: "A" },
        { name: "B" },
      ]);
      expect(emit).toHaveBeenLastCalledWith({
        $and: [{ name: "A" }, { name: "B" }],
      });
    });

    it("keeps the rows of the JSON editor's result while no record type is chosen", () => {
      fixture.componentRef.setInput("entityConstructor", undefined);
      const conditions = {
        log: { $elemMatch: { status: "M" } },
        "log.status": "F",
      };
      mockDialog.open.mockReturnValue({ afterClosed: () => of(conditions) });
      const emit = vi.spyOn(component.conditionsChange, "emit");

      component.openJsonEditor();

      expect(emit).toHaveBeenLastCalledWith(conditions);
    });
  });

  describe("properties of embedded fields", () => {
    @DatabaseEntity("ConditionsEditorEmbedTestEntity")
    class ConditionsEditorEmbedTestEntity extends Entity {
      @DatabaseField({
        label: "Log",
        dataType: "schema-embed",
        isArray: true,
        additional: {
          status: {
            label: "Status",
            dataType: "configurable-enum",
            additional: "genders",
          },
          date: { label: "Date", dataType: "date" },
        },
      })
      log: object[];
    }

    let embedDatatype: SchemaEmbedDatatype;

    beforeEach(() => {
      embedDatatype = TestBed.runInInjectionContext(
        () => new SchemaEmbedDatatype(),
      );
      mockEntitySchemaService.getDatatypeOrDefault.mockImplementation(
        (dataType: string) =>
          dataType === "schema-embed" ? embedDatatype : datatypeStub(dataType),
      );
      fixture.componentRef.setInput(
        "entityConstructor",
        ConditionsEditorEmbedTestEntity,
      );
    });

    it("offers the properties of an embedded field instead of the field itself", () => {
      expect(component.conditionFields().options.map((o) => o.id)).toEqual([
        "log.status",
        "log.date",
      ]);
      expect(component.conditionFields().excludedFields).toEqual(["log"]);
    });

    it("offers an embedded field only whole for conditions on the stored documents (e.g. permissions)", () => {
      // a change of the input after the editor started updates the fields
      fixture.componentRef.setInput("onStoredDocuments", true);

      expect(component.conditionFields().options.map((o) => o.id)).toEqual([
        "log",
      ]);
      expect(component.conditionFields().excludedFields).toEqual([]);
    });

    it("keeps a saved condition on an entry of an embedded field as stored for conditions on the stored documents", () => {
      fixture.componentRef.setInput("onStoredDocuments", true);
      const stored = { log: { $elemMatch: { status: "M" } } };
      component.conditions = stored;
      component.ngOnInit();

      expect(component.conditionsArray()).toEqual([stored]);
    });

    it("keeps a saved condition on a property of an embedded field as stored for conditions on the stored documents, also after an edit", () => {
      fixture.componentRef.setInput("onStoredDocuments", true);
      vi.spyOn(component.conditionsChange, "emit");
      component.conditions = { "log.status": "M" };
      component.ngOnInit();

      component.addCondition();

      expect(component.conditionsChange.emit).toHaveBeenLastCalledWith({
        "log.status": "M",
      });
    });

    it("keeps a condition on an entry of an embedded field as stored if the field has another operator", () => {
      const stored = { log: { $elemMatch: { status: "M" }, $size: 2 } };
      component.conditions = stored;
      component.ngOnInit();

      expect(component.conditionsArray()).toEqual([stored]);
    });

    it.each([
      [{ log: { $elemMatch: { status: "M" } }, name: "Ann" }],
      [{ "log.status": "M", name: "Ann" }],
    ])(
      "keeps a row with conditions on an embedded field and on another field as stored: %j",
      (row) => {
        component.conditions = { $or: [row] };
        component.ngOnInit();
        mockDialog.open.mockReturnValue({ afterClosed: () => of(undefined) });

        component.openJsonEditor();

        expect(mockDialog.open).toHaveBeenCalledWith(
          JsonEditorDialogComponent,
          { data: { value: { $or: [row] }, closeButton: true } },
        );
      },
    );

    it("offers the properties of embedded fields also when the record type is chosen later", () => {
      const editor = TestBed.createComponent(ConditionsEditorComponent);
      editor.componentRef.setInput("entityConstructor", null);
      editor.detectChanges();

      editor.componentRef.setInput(
        "entityConstructor",
        ConditionsEditorEmbedTestEntity,
      );
      editor.detectChanges();

      expect(
        editor.componentInstance.conditionFields().options.map((o) => o.id),
      ).toEqual(["log.status", "log.date"]);
    });

    it.each([
      ["status", { $in: ["M"] }, ["F"], { $in: ["F"] }],
      [
        "date",
        new Date(2026, 0, 5),
        new Date(2026, 1, 1),
        new Date(2026, 1, 1),
      ],
    ])(
      "edits a condition on one entry of an embedded field as a row of its property %s",
      (property, stored, edited, expectedStored) => {
        mockEntitySchemaService.valueToEntityFormat.mockImplementation(
          (value) => value,
        );
        mockEntitySchemaService.valueToDatabaseFormat.mockImplementation(
          (value) => value,
        );
        component.conditions = { log: { $elemMatch: { [property]: stored } } };
        component.ngOnInit();
        const emit = vi.spyOn(component.conditionsChange, "emit");

        expect(component.conditionsArray()).toEqual([
          { [`log.${property}`]: stored },
        ]);

        component.conditionFormControls.get("0").setValue(edited);

        expect(emit).toHaveBeenLastCalledWith({
          log: { $elemMatch: { [property]: expectedStored } },
        });
      },
    );
  });
});
