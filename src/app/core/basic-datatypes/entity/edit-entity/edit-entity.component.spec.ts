import { ComponentFixture, TestBed } from "@angular/core/testing";
import type { MockInstance } from "vitest";

import { EntityMapperService } from "#src/app/core/entity/entity-mapper/entity-mapper.service";
import { FormDialogService } from "#src/app/core/form-dialog/form-dialog.service";
import { Logging } from "#src/app/core/logging/logging.service";
import { FormControl, FormGroup, NgControl } from "@angular/forms";
import { DataFilter } from "#src/app/core/filter/filters/filters";
import { of } from "rxjs";
import { By } from "@angular/platform-browser";
import { MatTooltip } from "@angular/material/tooltip";
import { signal, WritableSignal } from "@angular/core";
import { MockedTestingModule } from "../../../../utils/mocked-testing.module";
import { TestEntity } from "../../../../utils/test-utils/TestEntity";
import { deferred } from "../../../../utils/test-utils/deferred";
import { CurrentRecordContext } from "../../../common-components/entity-form/current-record-state";
import { ValidatorContext } from "../../../common-components/entity-form/dynamic-form-validators/field-validator";
import { FormFieldConfig } from "../../../common-components/entity-form/FormConfig";
import { RegistryLookupError } from "../../../config/registry/dynamic-registry";
import { createEntityOfType } from "../../../demo-data/create-entity-of-type";
import { DatabaseEntity } from "../../../entity/database-entity.decorator";
import { setupCustomFormControlEditComponent } from "../../../entity/entity-field-edit/dynamic-edit/edit-component-test-utils";
import { Entity } from "../../../entity/model/entity";
import { LoginState } from "../../../session/session-states/login-state.enum";
import { CurrentUserSubject } from "../../../session/current-user-subject";
import { EntityDatatype } from "../entity.datatype";
import {
  applyTextToCreatedEntity,
  EditEntityComponent,
} from "./edit-entity.component";
import { SelectionConditionValidator } from "../selection-condition";

describe("EditEntityComponent", () => {
  let component: EditEntityComponent;
  let fixture: ComponentFixture<EditEntityComponent<any>>;
  let test1Entities: TestEntity[];
  let test2Entities: Test2Entity[];
  let formControl: FormControl;
  let loadTypeSpy: ReturnType<typeof vi.spyOn>;
  /** the state of the record being edited, as provided by the form this field is part of */
  let recordState: WritableSignal<Entity | undefined>;
  /** reads of the state of the record by this field */
  let readRecordState: ReturnType<typeof vi.fn>;

  @DatabaseEntity("Test2Entity")
  class Test2Entity extends TestEntity {}

  beforeEach(async () => {
    formControl = new FormControl();
    recordState = signal<Entity | undefined>(undefined);
    readRecordState = vi.fn(() => recordState());

    test1Entities = ["Abc", "Bcd", "Abd", "Aba"].map((s) => {
      return new TestEntity(s);
    });
    test2Entities = [new Test2Entity(), new Test2Entity()];
    const otherEntities: Entity[] = [createEntityOfType("OtherEntityType")];

    await TestBed.configureTestingModule({
      imports: [
        EditEntityComponent,
        MockedTestingModule.withState(LoginState.LOGGED_IN, [
          ...test1Entities,
          ...test2Entities,
          ...otherEntities,
        ]),
      ],
      providers: [
        { provide: NgControl, useValue: { control: formControl } },
        {
          provide: CurrentRecordContext,
          useValue: { currentRecord: readRecordState },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditEntityComponent);
    component = fixture.componentInstance;

    const entityMapper = TestBed.inject(EntityMapperService);
    loadTypeSpy = vi
      .spyOn(entityMapper, "loadType")
      .mockImplementation(async (type: string) => {
        if (type === TestEntity.ENTITY_TYPE) {
          return test1Entities as any;
        }
        if (type === Test2Entity.ENTITY_TYPE) {
          return test2Entities as any;
        }
        return [];
      });
    vi.spyOn(entityMapper, "load").mockImplementation(async (_type, id) => {
      const entity = [...test1Entities, ...test2Entities].find(
        (e) => e.getId() === id,
      );
      if (entity) {
        return entity as any;
      }
      throw Object.assign(new Error(`${id} not found`), { status: 404 });
    });

    setupCustomFormControlEditComponent(
      component,
      "testProperty",
      {
        additional: TestEntity.ENTITY_TYPE,
      },
      fixture,
    );
    component.ngControl = { control: formControl } as any;
  });

  async function refreshAvailableEntities() {
    await vi.waitFor(() =>
      expect((component as any).allEntities.isLoading()).toBe(false),
    );
    component.control().setValue(component.control().value);
    fixture.detectChanges();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.isLoading()).toBe(false),
    );
  }

  function testMultiFlag(
    formFieldConfig: Partial<FormFieldConfig>,
    expectedMulti: boolean,
  ) {
    component.multi = !expectedMulti;
    fixture.componentRef.setInput("formFieldConfig", {
      id: "test",
      ...formFieldConfig,
    });
    component.ngOnInit();
    expect(!!component.multi).toBe(expectedMulti);
  }

  it("should detect 'multi' select for array datatypes", () => {
    testMultiFlag(
      {
        dataType: EntityDatatype.dataType,
        isArray: true,
      },
      true,
    );

    testMultiFlag(
      {
        dataType: EntityDatatype.dataType,
      },
      false,
    );
  });

  it("should smartly distribute the input text to all toStringAttributes when creating a new record", async () => {
    class TestEntity extends Entity {
      static override toStringAttributes = ["firstName", "lastName"];
    }

    expect(applyTextToCreatedEntity(new TestEntity(), "one")).toEqual(
      expect.objectContaining({ firstName: "one" }),
    );
    expect(applyTextToCreatedEntity(new TestEntity(), "one two")).toEqual(
      expect.objectContaining({ firstName: "one", lastName: "two" }),
    );
    expect(applyTextToCreatedEntity(new TestEntity(), "one    two")).toEqual(
      expect.objectContaining({ firstName: "one", lastName: "two" }),
    );
    // if more input parts than toStringAttributes, put all remaining parts into last property:
    expect(applyTextToCreatedEntity(new TestEntity(), "one two three")).toEqual(
      expect.objectContaining({ firstName: "one", lastName: "two three" }),
    );
  });

  it("should not be in loading-state when all data is received", async () => {
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    fixture.detectChanges();
    expect(component.loading()).toBe(true);
    await vi.waitFor(() => expect(component.loading()).toBe(false));
  });

  it("should suggest all entities after an initial load", async () => {
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    fixture.detectChanges();
    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.value()).toHaveLength(
        test1Entities.length,
      ),
    );

    expect(component.availableEntitiesResource.value()).toHaveLength(
      test1Entities.length,
    );
    expect(component.availableEntitiesResource.value()).toEqual(
      expect.arrayContaining(test1Entities),
    );
  });

  it("suggests all entities of multiple different types if configured", async () => {
    fixture.componentRef.setInput("entityType", [
      TestEntity.ENTITY_TYPE,
      Test2Entity.ENTITY_TYPE,
    ]);
    fixture.detectChanges();
    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.value()).toHaveLength(
        test1Entities.length + test2Entities.length,
      ),
    );

    expect(component.availableEntitiesResource.value()).toEqual(
      [...test1Entities, ...test2Entities].sort((a, b) =>
        a.toString().localeCompare(b.toString()),
      ),
    );
  });

  it("should log warning when loading entity fails with unexpected error", async () => {
    const warnSpy = vi.spyOn(Logging, "warn");
    const entityMapper = TestBed.inject(EntityMapperService);
    vi.spyOn(entityMapper, "load").mockRejectedValue(
      Object.assign(new Error("server error"), { status: 500 }),
    );

    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    component.control().setValue([test1Entities[0].getId()]);
    fixture.detectChanges();

    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("LINKED_RECORD"),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it("shows inactive entities according to the includeInactive state", async () => {
    test1Entities[0].inactive = true;
    test1Entities[2].inactive = true;
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    fixture.detectChanges();
    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.value().length).toEqual(
        test1Entities.length - 2,
      ),
    );

    expect(component.availableEntitiesResource.value().length).toEqual(
      test1Entities.length - 2,
    );
    component.toggleIncludeInactive();
    fixture.detectChanges();
    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.value().length).toEqual(
        test1Entities.length,
      ),
    );
    expect(component.availableEntitiesResource.value().length).toEqual(
      test1Entities.length,
    );

    test1Entities[2].inactive = false;
    component.toggleIncludeInactive();
    fixture.detectChanges();
    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.value().length).toEqual(3),
    );
    expect(component.availableEntitiesResource.value().length).toEqual(3);
  });

  it("counts only the inactive records containing the searched text", async () => {
    const testEntities = [
      TestEntity.create("AB"),
      TestEntity.create("AC"),
      TestEntity.create("X"),
    ];
    testEntities.forEach((e) => (e.inactive = true));
    loadTypeSpy.mockResolvedValue(testEntities as any);

    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    fixture.detectChanges();
    await vi.waitFor(() =>
      expect(component.currentlyMatchingInactive()).toBe(3),
    );
    expect(component.currentlyMatchingInactive()).toBe(3);

    component.searchText.set("a");
    expect(component.currentlyMatchingInactive()).toBe(2);

    component.searchText.set("");
    expect(component.currentlyMatchingInactive()).toBe(3);
  });

  it("should show selected entities of type that is not configured", async () => {
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    component
      .control()
      .setValue([test1Entities[0].getId(), test2Entities[0].getId()]);
    fixture.detectChanges();
    await refreshAvailableEntities();
    await vi.waitFor(() =>
      expect(component.availableEntitiesResource.value()).toHaveLength(
        test1Entities.length + 1,
      ),
    );

    expect(component.control().value).toHaveLength(2);

    expect(component.control().value).toEqual(
      expect.arrayContaining([
        test1Entities[0].getId(),
        test2Entities[0].getId(),
      ]),
    );
    expect(component.availableEntitiesResource.value()).toHaveLength(
      test1Entities.length + 1,
    );
    expect(component.availableEntitiesResource.value()).toEqual(
      expect.arrayContaining([...test1Entities, test2Entities[0]]),
    );
  });

  it("should ignore a value that is not an entity id", async () => {
    // e.g. a misconfigured inherited default value can put a whole object here
    const debugSpy = vi.spyOn(Logging, "debug");
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    component
      .control()
      .setValue([{ id: "SOME_OPTION", label: "Some option" } as any]);
    fixture.detectChanges();
    await refreshAvailableEntities();

    expect(component.availableEntitiesResource.error()).toBeUndefined();
    expect(component.availableEntitiesResource.value()).toEqual(
      expect.arrayContaining(test1Entities),
    );
    expect(debugSpy).toHaveBeenCalledWith(
      expect.stringContaining("non-id value"),
      expect.anything(),
    );
  });

  it("should treat a value that is not an id of a known entity type like an inaccessible record", async () => {
    const warnSpy = vi.spyOn(Logging, "warn");
    warnSpy.mockClear();
    const entityMapper = TestBed.inject(EntityMapperService);
    vi.spyOn(entityMapper, "load").mockRejectedValue(
      new Error("Requested item is not registered in EntityRegistry"),
    );
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    component.control().setValue(["undefined"]);
    fixture.detectChanges();
    await refreshAvailableEntities();

    expect(warnSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("LINKED_RECORD"),
      expect.anything(),
      expect.anything(),
    );
    expect(component.hasInaccessible()).toBe(true);
    expect(component.control().value).toEqual(["undefined"]);
  });

  it("should expose one create option per entity type when multiple types are configured", () => {
    fixture.componentRef.setInput("entityType", [
      TestEntity.ENTITY_TYPE,
      Test2Entity.ENTITY_TYPE,
    ]);
    fixture.detectChanges();

    const options = component.createNewEntityOptions();

    expect(options).toHaveLength(2);
    expect(options[0].label).toBe(TestEntity.label ?? TestEntity.ENTITY_TYPE);
    expect(options[1].label).toBe(Test2Entity.label ?? Test2Entity.ENTITY_TYPE);
    expect(options[0].create).toBeTypeOf("function");
    expect(options[1].create).toBeTypeOf("function");
  });

  it("should create a new entity when user selects 'add new' and apply input text", async () => {
    fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
    fixture.detectChanges();
    const formDialogSpy = vi.spyOn(
      TestBed.inject(FormDialogService),
      "openFormPopup",
    );
    const savedEntity = new TestEntity("123");

    formDialogSpy.mockReturnValue({ afterClosed: () => of(undefined) } as any);
    const resultCancel = await component.createNewEntity("my new record");
    expect(resultCancel).toBeUndefined();

    formDialogSpy.mockReturnValue({
      afterClosed: () => of(savedEntity),
    } as any);
    const resultSave = await component.createNewEntity("my new record");
    expect(resultSave).toEqual(savedEntity);
    expect(formDialogSpy).toHaveBeenCalledWith(
      expect.objectContaining({ name: "my new record" }),
    );
  });

  describe("highlighting newly added values", () => {
    const savedEntityWith = (values: string[]) => {
      const entity = TestEntity.create({ name: "Activity" });
      entity._rev = "1-saved";
      (entity as any).testProperty = values;
      return entity;
    };

    const chipHighlightFlags = () =>
      Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll("mat-chip-row.chip"),
      ).map((chip) => ({
        added: chip.classList.contains("added"),
        icon: !!chip.querySelector(".added-icon"),
      }));

    beforeEach(() => {
      fixture.componentRef.setInput("formFieldConfig", {
        id: "testProperty",
        dataType: EntityDatatype.dataType,
        isArray: true,
        additional: TestEntity.ENTITY_TYPE,
      });
    });

    it("should highlight only chips that are not among the saved values of the entity", async () => {
      const [existing, added] = [test1Entities[0], test1Entities[1]];
      formControl.setValue([existing.getId(), added.getId()]);
      fixture.componentRef.setInput(
        "entity",
        savedEntityWith([existing.getId()]),
      );

      fixture.detectChanges();
      await refreshAvailableEntities();
      fixture.detectChanges();

      expect(chipHighlightFlags()).toEqual([
        { added: false, icon: false },
        { added: true, icon: true },
      ]);
    });

    it("should clear highlights once the entity is updated with the saved values", async () => {
      const [existing, added] = [test1Entities[0], test1Entities[1]];
      formControl.setValue([existing.getId(), added.getId()]);
      fixture.componentRef.setInput(
        "entity",
        savedEntityWith([existing.getId()]),
      );

      fixture.detectChanges();
      await refreshAvailableEntities();
      fixture.detectChanges();
      expect(chipHighlightFlags().map((c) => c.added)).toEqual([false, true]);

      fixture.componentRef.setInput(
        "entity",
        savedEntityWith([existing.getId(), added.getId()]),
      );
      fixture.detectChanges();

      expect(chipHighlightFlags().map((c) => c.added)).toEqual([false, false]);
    });

    it.each([
      {
        scenario: "the entity is new and unsaved",
        setup: (values: string[]) => {
          const entity = TestEntity.create({ name: "New" });
          (entity as any).testProperty = values;
          fixture.componentRef.setInput("entity", entity);
        },
      },
      {
        scenario: "no entity is given",
        setup: (values: string[]) => {
          fixture.componentRef.setInput("entity", undefined);
        },
      },
      {
        scenario: "highlightAdded is disabled",
        setup: (values: string[]) => {
          fixture.componentRef.setInput("entity", savedEntityWith([values[0]]));
          fixture.componentRef.setInput("highlightAdded", false);
        },
      },
    ])("should not highlight any chip when $scenario", async ({ setup }) => {
      const [existing, added] = [test1Entities[0], test1Entities[1]];
      const values = [existing.getId(), added.getId()];
      formControl.setValue(values);
      setup(values);

      fixture.detectChanges();
      await refreshAvailableEntities();
      fixture.detectChanges();

      expect(component.existingValues()).toBeUndefined();
      expect(chipHighlightFlags()).toEqual([
        { added: false, icon: false },
        { added: false, icon: false },
      ]);
    });
  });

  describe("with a selectionCondition", () => {
    const female = () => ({ id: "F", label: "female" });
    const male = () => ({ id: "M", label: "male" });

    beforeEach(() => {
      ["Abc", "Bcd", "Abd", "Aba"].forEach(
        (name, i) => (test1Entities[i].name = name),
      );
      ["BERLIN", "HAMBURG", "BERLIN", undefined].forEach(
        (location, i) => (test1Entities[i].other = location),
      );
      [female(), male(), female(), undefined].forEach(
        (category, i) => (test1Entities[i].category = category),
      );
    });

    /**
     * Render the field while editing a record with the given (unsaved) values.
     */
    function editRecordWithCondition(
      selectionCondition: DataFilter<any>,
      recordValues: Record<string, unknown> = {},
      entityType: string | string[] = TestEntity.ENTITY_TYPE,
      fieldConfig: Partial<FormFieldConfig> = {},
    ) {
      changeRecord(recordValues);
      fixture.componentRef.setInput("formFieldConfig", {
        id: "testProperty",
        additional: entityType,
        validators: { selectionCondition },
        ...fieldConfig,
      });
      fixture.detectChanges();
    }

    /** the user edits the record, so its form provides a new state */
    function changeRecord(recordValues: Record<string, unknown>) {
      recordState.set(Object.assign(new TestEntity(), recordValues));
    }

    /** the validator of a field with the given condition (by default a field of one single record) */
    function buildValidator(
      condition: DataFilter<any>,
      context: Partial<ValidatorContext> = {},
    ) {
      return TestBed.runInInjectionContext(
        () => new SelectionConditionValidator(),
      ).build(condition, {
        entity: undefined,
        field: { id: "linked", additional: TestEntity.ENTITY_TYPE },
        singleRecord: true,
        config: { selectionCondition: condition },
        ...context,
      });
    }

    /** the ids of the selected records and options that are marked as not matching the condition */
    async function expectMarkedAsNotMatching(expected: string[]) {
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect([...component.ineligibleIds()]).toEqual(expected);
      });
    }

    async function expectOfferedNames(expected: string[]) {
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(sortedNames(component.options())).toEqual(expected);
      });
    }

    it.each([
      ["a fixed condition", { other: { $in: ["BERLIN"] } }, {}, ["Abc", "Abd"]],
      [
        "a condition referring to a field of the record being edited",
        { other: { $in: ["$current_record.other"] } },
        { other: "HAMBURG" },
        ["Bcd"],
      ],
      [
        "a condition referring to an enum field of the record being edited",
        { category: { $in: ["$current_record.category"] } },
        { category: female() },
        ["Abc", "Abd"],
      ],
      [
        "a condition referring to an empty field of the record being edited (not applied)",
        { other: { $in: ["$current_record.other"] } },
        { other: null },
        ["Aba", "Abc", "Abd", "Bcd"],
      ],
      [
        "a fixed condition next to a condition referring to an empty field (only the latter is not applied)",
        {
          other: { $in: ["BERLIN"] },
          category: { $in: ["$current_record.category"] },
        },
        { category: null },
        ["Abc", "Abd"],
      ],
      [
        "alternatives of which one refers to an empty field (that one does not restrict, so neither do the others)",
        {
          $or: [
            { other: { $in: ["BERLIN"] } },
            { category: { $in: ["$current_record.category"] } },
          ],
        },
        { category: null },
        ["Aba", "Abc", "Abd", "Bcd"],
      ],
    ])(
      "offers the records matching %s",
      async (_, condition, recordValues, expectedNames) => {
        editRecordWithCondition(condition, recordValues);

        await expectOfferedNames(expectedNames);
      },
    );

    it("shares the records it loaded and the record types it offers with the field's validator", async () => {
      const condition = { other: { $in: ["BERLIN"] } };
      // the form config links to several types, but the dropdown is set to offer only one
      fixture.componentRef.setInput("entityType", TestEntity.ENTITY_TYPE);
      editRecordWithCondition(condition, {}, [
        TestEntity.ENTITY_TYPE,
        Test2Entity.ENTITY_TYPE,
      ]);
      await expectOfferedNames(["Abc", "Abd"]);
      const entityMapper = TestBed.inject(EntityMapperService);
      const loadSpy = vi.spyOn(entityMapper, "load");
      const validator = buildValidator(condition, {
        field: {
          id: "linked",
          additional: [TestEntity.ENTITY_TYPE, Test2Entity.ENTITY_TYPE],
        },
        singleRecord: false,
      });
      const hamburg = test1Entities[1];
      formControl.setValue(hamburg.getId());
      formControl.markAsDirty();

      expect(await validator(formControl)).toEqual({
        selectionCondition: expect.objectContaining({
          errorMessage: expect.stringContaining(hamburg.toString()),
        }),
      });
      expect(loadSpy).not.toHaveBeenCalledWith(
        TestEntity.ENTITY_TYPE,
        expect.anything(),
      );

      // once the dropdown is gone, the validator loads the record itself (with the types of the field config)
      fixture.destroy();
      expect(await validator(formControl)).toBeNull();
    });

    it("updates the offered records when the record being edited is changed", async () => {
      editRecordWithCondition(
        { other: { $in: ["$current_record.other"] } },
        { other: "HAMBURG" },
      );
      await expectOfferedNames(["Bcd"]);

      changeRecord({ other: "BERLIN" });
      fixture.detectChanges();

      await expectOfferedNames(["Abc", "Abd"]);
    });

    it("updates the offered records when the profile of the logged-in user is changed", async () => {
      const currentUser = TestBed.inject(CurrentUserSubject);
      currentUser.next(TestEntity.create({ other: "HAMBURG" }));
      editRecordWithCondition({ other: { $in: ["$current_user.other"] } });
      await expectOfferedNames(["Bcd"]);

      currentUser.next(TestEntity.create({ other: "BERLIN" }));
      fixture.detectChanges();

      await expectOfferedNames(["Abc", "Abd"]);
    });

    describe("referring to a field of a linked record", () => {
      const condition = { _id: { $in: ["$current_record.ref.refMixed"] } };
      let parent: TestEntity;
      let otherParent: TestEntity;
      let loadSpy: MockInstance<EntityMapperService["load"]>;

      beforeEach(() => {
        [parent, otherParent] = test2Entities;
        parent.refMixed = [test1Entities[0].getId(), test1Entities[2].getId()];
        otherParent.refMixed = [test1Entities[1].getId()];
        loadSpy = vi.mocked(TestBed.inject(EntityMapperService).load);
      });

      it("only offers the records selected in the record that is linked at the moment", async () => {
        editRecordWithCondition(condition, { ref: parent.getId() });
        await expectOfferedNames(["Abc", "Abd"]);

        changeRecord({ ref: otherParent.getId() });
        fixture.detectChanges();

        await expectOfferedNames(["Bcd"]);
      });

      it("offers no further records while the linked record is loading", async () => {
        const loading = deferred<Entity>();
        loadSpy.mockReturnValueOnce(loading.promise);
        editRecordWithCondition(condition, { ref: parent.getId() });
        await refreshAvailableEntities();

        expect(component.availableEntitiesResource.value()).toEqual([]);
        expect(component.loading()).toBe(true);

        loading.resolve(parent);
        await expectOfferedNames(["Abc", "Abd"]);
      });

      it.each([
        ["is not found", Object.assign(new Error(), { status: 404 })],
        [
          "has an unknown record type",
          new RegistryLookupError("EntityRegistry", "Unknown"),
        ],
      ])(
        "offers all records without reporting a problem if the linked record %s",
        async (_, error) => {
          const warnSpy = vi.spyOn(Logging, "warn");
          warnSpy.mockClear();
          loadSpy.mockRejectedValueOnce(error);

          editRecordWithCondition(condition, { ref: "Unknown:1" });

          await expectOfferedNames(["Aba", "Abc", "Abd", "Bcd"]);
          expect(warnSpy).not.toHaveBeenCalled();
        },
      );

      it("re-checks the selected records with the latest version of the linked record", async () => {
        editRecordWithCondition(condition, { ref: parent.getId() });
        formControl.setValue(test1Entities[1].getId());
        await expectMarkedAsNotMatching([test1Entities[1].getId()]);

        // e.g. an automated update adds the selected record to the linked record
        const updatedParent = parent.copy();
        updatedParent.refMixed = [...parent.refMixed, test1Entities[1].getId()];
        await TestBed.inject(EntityMapperService).save(updatedParent);

        await expectMarkedAsNotMatching([]);
      });

      it("does not load the linked record again when another field of the record changes", async () => {
        editRecordWithCondition(condition, { ref: parent.getId() });
        await expectOfferedNames(["Abc", "Abd"]);
        loadSpy.mockClear();

        changeRecord({ ref: parent.getId(), other: "changed" });
        fixture.detectChanges();
        await fixture.whenStable();

        expect(loadSpy).not.toHaveBeenCalled();
        await expectOfferedNames(["Abc", "Abd"]);
      });

      it("warns about a selected record that the linked record does not have", async () => {
        const form = new FormGroup({
          ref: new FormControl(parent.getId()),
          linked: new FormControl(test1Entities[1].getId()),
        });
        form.controls.linked.markAsDirty();
        const validator = buildValidator(condition, {
          entity: TestEntity.create({ ref: parent.getId() }),
        });

        expect(await validator(form.controls.linked)).toEqual({
          selectionCondition: expect.objectContaining({
            errorMessage: expect.stringContaining(test1Entities[1].toString()),
          }),
        });

        form.controls.linked.setValue(test1Entities[0].getId());
        expect(await validator(form.controls.linked)).toBeNull();
      });

      it("checks the selected records with the linked record that the dropdown has loaded", async () => {
        editRecordWithCondition(condition, { ref: parent.getId() });
        await expectOfferedNames(["Abc", "Abd"]);
        const validator = buildValidator(condition, {
          entity: TestEntity.create({ ref: parent.getId() }),
        });
        formControl.setValue(test1Entities[1].getId());
        formControl.markAsDirty();
        loadSpy.mockClear();

        expect(await validator(formControl)).toEqual({
          selectionCondition: expect.objectContaining({
            errorMessage: expect.stringContaining(test1Entities[1].toString()),
          }),
        });
        expect(loadSpy).not.toHaveBeenCalled();
      });
    });

    it("does not apply references to the record if it edits several records at once (no record)", async () => {
      editRecordWithCondition({ other: { $in: ["$current_record.other"] } });
      recordState.set(undefined);
      fixture.detectChanges();

      await expectOfferedNames(["Aba", "Abc", "Abd", "Bcd"]);
    });

    it("does not follow the record while the field has no selectionCondition", () => {
      fixture.componentRef.setInput("formFieldConfig", {
        id: "testProperty",
        additional: TestEntity.ENTITY_TYPE,
      });
      fixture.detectChanges();

      expect(readRecordState).not.toHaveBeenCalled();
    });

    it("does not apply the condition to a field referencing multiple entity types", async () => {
      editRecordWithCondition({ other: { $in: ["BERLIN"] } }, {}, [
        TestEntity.ENTITY_TYPE,
        Test2Entity.ENTITY_TYPE,
      ]);

      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(component.availableEntitiesResource.value()).toHaveLength(
          test1Entities.length + test2Entities.length,
        );
      });
    });

    it("keeps offering a selected record that does not match the condition", async () => {
      formControl.setValue(test1Entities[1].getId()); // Bcd in HAMBURG
      editRecordWithCondition({ other: { $in: ["BERLIN"] } });

      await expectOfferedNames(["Abc", "Abd", "Bcd"]);
    });

    it("marks only the selected records not matching the condition", async () => {
      formControl.setValue([
        test1Entities[0].getId(), // Abc: matching
        test1Entities[1].getId(), // Bcd: not matching
      ]);
      editRecordWithCondition({ other: { $in: ["BERLIN"] } });
      const marks = () =>
        fixture.debugElement
          .queryAll(By.directive(MatTooltip))
          .map((el) => el.injector.get(MatTooltip).message)
          .filter(
            (m) => m === "Not matching the selection conditions of this field",
          );

      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(marks()).toHaveLength(1); // only Bcd
      });
    });

    it("counts the records each toggle would additionally show", async () => {
      test1Entities[1].inactive = true; // Bcd: not matching, inactive
      test1Entities[2].inactive = true; // Abd: matching, inactive
      editRecordWithCondition({ other: { $in: ["BERLIN"] } });
      await expectOfferedNames(["Abc"]);
      expect(component.currentlyMatchingInactive()).toBe(1);
      expect(component.currentlyMatchingIneligible()).toBe(1);

      component.toggleIncludeIneligible();
      fixture.detectChanges();

      await expectOfferedNames(["Aba", "Abc"]);
      expect(component.currentlyMatchingInactive()).toBe(2);
      expect(component.currentlyMatchingIneligible()).toBe(1);
    });

    function searchInput() {
      return component.autocompleteComponent.inputElement()!._elementRef
        .nativeElement as HTMLInputElement;
    }

    /** the user clicks into the field, which opens the dropdown to search the options */
    async function openDropdown() {
      searchInput().focus();
      component.autocompleteComponent.onContainerClick(new MouseEvent("click"));
      component.autocompleteComponent.autocomplete()!.openPanel();
      fixture.detectChanges();
      // the dropdown writes the reset search text into the input asynchronously
      await fixture.whenStable();
    }

    /** the user types into the search input of the open dropdown */
    function typeSearchText(text: string) {
      const input = searchInput();
      input.value = text;
      input.dispatchEvent(new Event("input"));
      fixture.detectChanges();
    }

    it.each([
      // Bcd and Aba do not match the condition, Abd is inactive
      ["not matching the condition", "bcd", ["Abc", "Bcd"], 0, 0],
      ["inactive", "ABD", ["Abc", "Abd"], 0, 0],
      ["only part of its name", "Ab", ["Abc"], 1, 1],
    ])(
      "offers a record named exactly like the searched text even if it is %s",
      async (
        _,
        searchText,
        expectedNames,
        expectedInactiveCount,
        expectedIneligibleCount,
      ) => {
        test1Entities[2].inactive = true;
        editRecordWithCondition({ other: { $in: ["BERLIN"] } });
        await expectOfferedNames(["Abc"]);
        await openDropdown();

        typeSearchText(searchText);

        await expectOfferedNames(expectedNames);
        // the toggles only count the records matching the text that they would still add
        expect(component.currentlyMatchingInactive()).toBe(
          expectedInactiveCount,
        );
        expect(component.currentlyMatchingIneligible()).toBe(
          expectedIneligibleCount,
        );
      },
    );

    it("still offers the record named like the searched text after closing and reopening a multi-select dropdown", async () => {
      editRecordWithCondition(
        { other: { $in: ["BERLIN"] } },
        {},
        TestEntity.ENTITY_TYPE,
        { isArray: true },
      );
      await expectOfferedNames(["Abc", "Abd"]);
      await openDropdown();
      typeSearchText("Bcd");
      await expectOfferedNames(["Abc", "Abd", "Bcd"]);

      searchInput().dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          keyCode: 27,
          bubbles: true,
        }),
      );
      fixture.detectChanges();
      expect(component.autocompleteComponent.autocomplete()!.panelOpen).toBe(
        false,
      );
      await openDropdown();

      expect(searchInput().value).toBe("Bcd");
      await expectOfferedNames(["Abc", "Abd", "Bcd"]);
      expect(component.autocompleteComponent.showAddOption()).toBe(false);
    });

    it("stops offering the record named like the searched text when the text is cleared", async () => {
      editRecordWithCondition({ other: { $in: ["BERLIN"] } });
      await openDropdown();
      typeSearchText("Bcd");
      await expectOfferedNames(["Abc", "Abd", "Bcd"]);

      typeSearchText("");

      await expectOfferedNames(["Abc", "Abd"]);
    });

    it("keeps the options unchanged while the searched text names a record that is offered anyway", async () => {
      editRecordWithCondition({ other: { $in: ["BERLIN"] } });
      await expectOfferedNames(["Abc", "Abd"]);
      const options = component.options();
      await openDropdown();

      typeSearchText("Abc");

      expect(component.options()).toBe(options);
    });

    it("does not count selected records, which are shown anyway", async () => {
      test1Entities[2].inactive = true; // Abd: matching, inactive
      formControl.setValue([
        test1Entities[1].getId(), // Bcd: not matching
        test1Entities[2].getId(),
      ]);
      editRecordWithCondition({ other: { $in: ["BERLIN"] } });
      await expectOfferedNames(["Abc", "Abd", "Bcd"]);

      expect(component.currentlyMatchingIneligible()).toBe(1); // only Aba
      expect(component.currentlyMatchingInactive()).toBe(0);
    });

    it("keeps an invalid condition out of remote monitoring and its record values out of the logs", async () => {
      const warnSpy = vi.spyOn(Logging, "warn");
      const debugSpy = vi.spyOn(Logging, "debug");

      editRecordWithCondition(
        { other: { $in: "$current_record.other" } }, // resolves to a string, but $in needs a list
        { other: "SECRET-VALUE" },
      );

      await expectOfferedNames(["Aba", "Abc", "Abd", "Bcd"]);
      expect(warnSpy).not.toHaveBeenCalled();
      expect(debugSpy).toHaveBeenCalledWith(
        expect.stringContaining("selectionCondition"),
        expect.anything(),
      );
      expect(JSON.stringify(debugSpy.mock.calls)).not.toContain("SECRET-VALUE");
    });

    it("pre-fills a new record so that it matches the condition, already before the first change detection", async () => {
      changeRecord({ other: "BERLIN" });
      fixture.componentRef.setInput("formFieldConfig", {
        id: "testProperty",
        additional: TestEntity.ENTITY_TYPE,
        validators: {
          selectionCondition: { other: { $in: ["$current_record.other"] } },
        },
      });
      const formDialogSpy = vi
        .spyOn(TestBed.inject(FormDialogService), "openFormPopup")
        .mockReturnValue({ afterClosed: () => of(undefined) } as any);

      await component.createNewEntity("Chris");

      expect(formDialogSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Chris", other: "BERLIN" }),
      );
    });
  });

  describe("in a link to the record's own type", () => {
    const ownRecord = () => test1Entities[0];

    /** @param currentRecord the record the form edits, `undefined` for several records (bulk edit) */
    function editOwnRecord(currentRecord: Entity | undefined) {
      fixture.componentRef.setInput("entity", ownRecord());
      fixture.componentRef.setInput("formFieldConfig", {
        id: "testProperty",
        additional: TestEntity.ENTITY_TYPE,
      });
      recordState.set(currentRecord);
      fixture.detectChanges();
    }

    function offeredIds(): string[] {
      return component.availableEntitiesResource.value().map((e) => e.getId());
    }

    it.each<[string, boolean, boolean, boolean]>([
      ["does not offer the record being edited", false, false, false],
      [
        "still shows the record if it already links to itself",
        true,
        false,
        true,
      ],
      [
        "offers all records if the form edits several records at once (bulk edit)",
        false,
        true,
        true,
      ],
    ])("%s", async (_, linksToItself, severalRecords, ownRecordOffered) => {
      if (linksToItself) {
        formControl.setValue(ownRecord().getId());
      }
      editOwnRecord(severalRecords ? undefined : ownRecord());

      await vi.waitFor(() => {
        fixture.detectChanges();
        const offered = offeredIds();
        expect(offered).toHaveLength(
          ownRecordOffered ? test1Entities.length : test1Entities.length - 1,
        );
        expect(offered.includes(ownRecord().getId())).toBe(ownRecordOffered);
      });
    });

    it("does not count the record being edited for the toggle showing inactive records", async () => {
      ownRecord().inactive = true;
      editOwnRecord(ownRecord());

      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(component.availableEntitiesResource.value()).toHaveLength(
          test1Entities.length - 1,
        );
      });
      expect(component.currentlyMatchingInactive()).toBe(0);
    });
  });
});

function sortedNames(entities: Entity[]): string[] {
  return entities.map((e) => e["name"]).sort((a, b) => a.localeCompare(b));
}
