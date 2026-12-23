import { TestBed } from "@angular/core/testing";

import { InheritedValueService } from "./inherited-value.service";
import { Entity } from "../../core/entity/model/entity";
import { EntityMapperService } from "../../core/entity/entity-mapper/entity-mapper.service";
import { DatabaseIndexingService } from "../../core/entity/database-indexing/database-indexing.service";
import {
  cleanUpTemporarySchemaFields,
  getDefaultInheritedForm,
  initFormWithDefaultValues,
} from "../../core/default-values/default-value-service/default-value.service.test-utils";
import { FormControl, FormGroup } from "@angular/forms";
import { EntityForm } from "../../core/common-components/entity-form/entity-form";
import { DefaultValueService } from "../../core/default-values/default-value-service/default-value.service";
import { computed, EventEmitter } from "@angular/core";
import { EntityAbility } from "../../core/permissions/ability/entity-ability";
import { UpdatedEntity } from "../../core/entity/model/entity-update";
import { Config } from "../../core/config/config";
import { Subject } from "rxjs";
import { DefaultValueStrategy } from "../../core/default-values/default-value-strategy.interface";
import { EntitySchemaService } from "../../core/entity/schema/entity-schema.service";
import { DefaultValueConfigInheritedField } from "./inherited-field-config";
import {
  DatabaseEntity,
  EntityRegistry,
} from "#src/app/core/entity/database-entity.decorator";
import { DatabaseField } from "#src/app/core/entity/database-field.decorator";

@DatabaseEntity("InheritingParent")
class InheritingParent extends Entity {
  @DatabaseField() region: string;
}

@DatabaseEntity("InheritingChild")
class InheritingChild extends Entity {
  @DatabaseField({ dataType: "entity", additional: "InheritingParent" })
  parent: string | string[];

  @DatabaseField({
    defaultValue: {
      mode: "inherited-field",
      config: { sourceReferenceField: "parent", sourceValueField: "region" },
    },
  })
  region: string;
}

@DatabaseEntity("CopyingAction")
class CopyingAction extends Entity {
  @DatabaseField({ dataType: "entity", additional: "CopyingAction" })
  parentAction: string;

  @DatabaseField({
    isArray: true,
    defaultValue: {
      mode: "inherited-field",
      config: {
        sourceReferenceEntity: "CopyingAction",
        sourceReferenceField: "parentAction",
        sourceValueField: "schools",
        aggregation: "add",
        copyToNewRecords: true,
      },
    },
  })
  schools: string[];
}

describe("InheritedValueService", () => {
  let service: InheritedValueService;
  let defaultValueService: DefaultValueService;
  let mockEntityMapperService: any;
  let mockAbility: any;
  let mockIndexing: any;
  const updateSubject = new Subject<UpdatedEntity<Config>>();

  beforeEach(() => {
    mockEntityMapperService = {
      load: vi.fn(),
      loadType: vi.fn(),
      receiveUpdates: vi.fn(),
      // a local database, whose linked records are found through the reference index
      supportsFind: vi.fn(() => false),
    };
    mockEntityMapperService.receiveUpdates.mockReturnValue(updateSubject);
    mockIndexing = {
      generateIndexOnProperty: vi.fn().mockResolvedValue(undefined),
      queryIndexDocs: vi.fn().mockResolvedValue([]),
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DefaultValueStrategy,
          useClass: InheritedValueService,
          multi: true,
        },
        { provide: EntityMapperService, useValue: mockEntityMapperService },
        { provide: DatabaseIndexingService, useValue: mockIndexing },
        { provide: EntityAbility, useValue: mockAbility },
        {
          provide: EntitySchemaService,
          useValue: {
            valueToEntityFormat: (v) => v,
            valueToDatabaseFormat: (v) => v,
          },
        },
        EntityRegistry,
      ],
    });
    // @ts-ignore
    service = TestBed.inject<DefaultValueStrategy[]>(DefaultValueStrategy)[0];
    defaultValueService = TestBed.inject(DefaultValueService);
  });

  afterEach(() => {
    cleanUpTemporarySchemaFields();
  });

  it("should do nothing, if field in parent entity is missing", async () => {
    // given
    let entity = new Entity();

    let form: EntityForm<any> = {
      formGroup: new FormGroup<any>({
        field1: new FormControl(),
      }),
      onFormStateChange: new EventEmitter(),
      entity: entity,
      fieldConfigs: [],
      watcher: new Map(),
    };

    let targetFormControl = form.formGroup.get("field1");

    // when
    await service.watchDefaultValue(
      targetFormControl,
      {
        id: "field1",
        defaultValue: {
          mode: "inherited-field",
          config: {
            sourceValueField: "invalid-field",
            sourceReferenceField: "reference-1",
          },
        },
      },
      form,
    );

    // then
    expect(targetFormControl.value).toBe(undefined);
  });

  it("should set default value on FormControl, if target field empty", async () => {
    vi.useFakeTimers();
    try {
      // given
      let entity = new Entity("Entity:0");
      entity["foo"] = "bar";
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity));

      let form: EntityForm<any> = {
        formGroup: new FormGroup<any>({
          field1: new FormControl(),
          field2: new FormControl(),
        }),
        onFormStateChange: new EventEmitter(),
        entity: entity,
        fieldConfigs: [],
        watcher: new Map(),
      };

      let targetFormControl = form.formGroup.get("field1");

      // when
      await service.watchDefaultValue(
        targetFormControl,
        {
          id: "field1",
          isArray: false,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "field2",
            },
          },
        },
        form,
      );

      // when
      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("field2").setValue("Entity:0");
      await vi.advanceTimersByTimeAsync(10); // fetching reference is always async

      // then
      expect(form.watcher.has("inheritIntoNewRecord_field1")).toBe(true);
      expect(targetFormControl.value).toBe("bar");
    } finally {
      vi.useRealTimers();
    }
  });

  it("should set default array value on FormControl, if target field empty", async () => {
    vi.useFakeTimers();
    try {
      // given
      let entity = new Entity("Entity:0");
      entity["foo"] = ["bar", "doo"];
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity));

      let form: EntityForm<any> = {
        formGroup: new FormGroup<any>({
          newField1: new FormControl(),
          newField2: new FormControl(),
        }),
        onFormStateChange: new EventEmitter(),
        entity: entity,
        fieldConfigs: [],
        watcher: new Map(),
      };

      let targetFormControl = form.formGroup.get("newField1");

      // when
      await service.watchDefaultValue(
        targetFormControl,
        {
          id: "newField1",
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "newField2",
            },
          },
        },
        form,
      );

      // when
      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("newField2").setValue("Entity:0");
      await vi.advanceTimersByTimeAsync(10); // fetching reference is always async

      // then
      expect(form.watcher.has("inheritIntoNewRecord_newField1")).toBe(true);
      expect(targetFormControl.value).toEqual(["bar", "doo"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should set value on FormControl, if source is single value array", async () => {
    vi.useFakeTimers();
    try {
      // given
      let form = getDefaultInheritedForm({
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });

      let entity0 = new Entity("Entity:0");
      entity0["foo"] = ["bar"];
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity0));

      // when
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("reference-1").setValue(["Entity:0"]);
      await vi.advanceTimersByTimeAsync(10); // fetching reference is always async

      // then
      expect(form.formGroup.get("field").value).toEqual(["bar"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each<[(string | string[])[], string | string[]]>([
    [["Delhi", "Delhi"], "Delhi"],
    [["Delhi", "Mumbai"], undefined],
    [["Delhi", undefined, "Delhi"], "Delhi"],
    [[undefined, undefined], undefined],
    [["Delhi", "missing"], undefined],
    [
      [
        ["x", "y"],
        ["y", "x"],
      ],
      ["x", "y"],
    ],
  ])(
    "should inherit only the common value of several linked parents with values %j: %s",
    async (parentValues, expected) => {
      vi.useFakeTimers();
      try {
        const form = getDefaultInheritedForm({
          field: {
            defaultValue: {
              mode: "inherited-field",
              config: {
                sourceValueField: "foo",
                sourceReferenceField: "reference-1",
              },
            },
          },
        });
        const parents = new Map(
          parentValues.map((value, i) => {
            const parent = new Entity(`Entity:${i}`);
            parent["foo"] = value;
            return [parent.getId(), value === "missing" ? undefined : parent];
          }),
        );
        mockEntityMapperService.load.mockImplementation((_type, id) =>
          Promise.resolve(parents.get(id)),
        );

        await initFormWithDefaultValues(defaultValueService, form);
        await vi.advanceTimersByTimeAsync(0);
        form.formGroup.get("reference-1").setValue([...parents.keys()]);
        await vi.advanceTimersByTimeAsync(10); // fetching reference is always async

        expect(form.formGroup.get("field").value).toEqual(expected);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it.each([[["A"]], [["A", "B"]]])(
    "should apply the value mapping before comparing the values of the linked parents %j of a new record",
    async (parentValues) => {
      vi.useFakeTimers();
      try {
        const form = getDefaultInheritedForm({
          field: {
            defaultValue: {
              mode: "inherited-field",
              config: {
                sourceValueField: "foo",
                sourceReferenceField: "reference-1",
                valueMapping: { A: "X", B: "X" },
              },
            },
          },
        });
        mockEntityMapperService.load.mockImplementation((_type, id) => {
          const parent = new Entity(id);
          parent["foo"] = parentValues[Number(id.split(":")[1])];
          return Promise.resolve(parent);
        });

        await initFormWithDefaultValues(defaultValueService, form);
        await vi.advanceTimersByTimeAsync(0);
        form.formGroup
          .get("reference-1")
          .setValue(parentValues.map((_, i) => `Entity:${i}`));
        await vi.advanceTimersByTimeAsync(10);

        expect(form.formGroup.get("field").value).toBe("X");
        expect(
          defaultValueService.getDefaultValueUiHint(form, "field").isInSync,
        ).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("should reset FormControl, if parent (array) field got cleared", async () => {
    vi.useFakeTimers();
    try {
      // given
      let form = getDefaultInheritedForm({
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });

      let entity0 = new Entity();
      entity0["foo"] = ["bar", "doo"];
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity0));

      // when
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("reference-1").setValue("foo");
      await vi.advanceTimersByTimeAsync(0);

      expect(form.formGroup.get("field").value).toEqual(["bar", "doo"]);

      // when/then
      form.formGroup.get("reference-1").setValue(null);
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);

      form.formGroup.get("reference-1").setValue(undefined);
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);

      form.formGroup.get("reference-1").setValue("");
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should reset FormControl, if parent (single value) field got cleared", async () => {
    vi.useFakeTimers();
    try {
      // given
      let form = getDefaultInheritedForm({
        field: {
          isArray: false,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });

      let entity0 = new Entity();
      entity0["foo"] = "bar";
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity0));

      // when
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("reference-1").setValue("foo");
      await vi.advanceTimersByTimeAsync(0);

      expect(form.formGroup.get("field").value).toBe("bar");

      // when/then
      form.formGroup.get("reference-1").setValue(null);
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);

      form.formGroup.get("reference-1").setValue(undefined);
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);

      form.formGroup.get("reference-1").setValue("");
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should reset the inherited value of a new record if the user clears the parent it was created with", async () => {
    vi.useFakeTimers();
    try {
      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      // e.g. a new record created from the details view of its parent
      form.entity["reference-1"] = "Entity:0";
      form.formGroup.get("reference-1").setValue("Entity:0");
      const parent = new Entity("Entity:0");
      parent["foo"] = "bar";
      mockEntityMapperService.load.mockResolvedValue(parent);

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);
      expect(form.formGroup.get("field").value).toBe("bar");

      form.formGroup.get("reference-1").setValue(null);
      await vi.advanceTimersByTimeAsync(0);

      expect(form.formGroup.get("field").value).toBeUndefined();
      expect(
        defaultValueService.getDefaultValueUiHint(form, "field"),
      ).toMatchObject({ isEmpty: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("should do nothing, if parent entity does not exist", async () => {
    vi.useFakeTimers();
    try {
      // given
      let form = getDefaultInheritedForm({
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });

      mockEntityMapperService.load.mockReturnValue(Promise.resolve(undefined));

      // when
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      // when/then
      form.formGroup.get("reference-1").setValue("non-existing-entity-id");
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should skip a linked value that is not an id and inherit from the other linked parents", async () => {
    vi.useFakeTimers();
    try {
      let parent = new Entity("Entity:0");
      parent["foo"] = "bar";
      mockEntityMapperService.load.mockResolvedValue(parent);
      let form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      form.formGroup
        .get("reference-1")
        .setValue([{ _id: "Entity:1" }, "Entity:0"]);
      await vi.advanceTimersByTimeAsync(0);

      expect(mockEntityMapperService.load).toHaveBeenCalledTimes(1);
      expect(form.formGroup.get("field").value).toBe("bar");
    } finally {
      vi.useRealTimers();
    }
  });

  it("should not throw if parent entity load fails while initializing inherited values", async () => {
    vi.useFakeTimers();
    try {
      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      form.entity = new Entity("Entity:123");
      form.formGroup.get("reference-1").setValue("User:missing");
      mockEntityMapperService.load.mockReturnValue(
        Promise.reject(new Error("forbidden")),
      );

      let thrownError: Error | undefined;
      const initialization = initFormWithDefaultValues(
        defaultValueService,
        form,
      ).catch((error: Error) => (thrownError = error));
      await vi.advanceTimersByTimeAsync(0);
      await initialization;

      expect(thrownError).toBeUndefined();
      expect(
        defaultValueService.getDefaultValueUiHint(form, "field"),
      ).toMatchObject({ isEmpty: true, noCommonValue: "unavailable" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("should do nothing, if formGroup is disabled", async () => {
    vi.useFakeTimers();
    try {
      // given
      let form = getDefaultInheritedForm({
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });

      form.formGroup.disable();

      mockEntityMapperService.load.mockReturnValue(Promise.resolve(undefined));

      // when
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      // when/then
      form.formGroup.get("reference-1").setValue("non-existing-entity-id");
      await vi.advanceTimersByTimeAsync(0); // fetching reference is always async
      expect(form.formGroup.get("field").value).toBe(null);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should set value on FormControl, if source is not in formGroup but set on entity", async () => {
    vi.useFakeTimers();
    try {
      // given
      let form = getDefaultInheritedForm({
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      form.formGroup.removeControl("reference-1");

      let entity0 = new Entity();
      entity0["foo"] = ["bar"];
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity0));
      form.entity["reference-1"] = entity0.getId();

      // when
      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      // then
      expect(form.formGroup.get("field").value).toEqual(["bar"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should handle copying single value to array field", async () => {
    vi.useFakeTimers();
    try {
      let entity = new Entity("User:Test");
      entity["status"] = "ongoing";
      mockEntityMapperService.load.mockReturnValue(Promise.resolve(entity));

      let form: EntityForm<any> = {
        formGroup: new FormGroup<any>({
          field1: new FormControl(),
          field2: new FormControl(),
        }),
        onFormStateChange: new EventEmitter(),
        entity: new Entity(),
        fieldConfigs: [],
        watcher: new Map(),
      };

      let targetFormControl = form.formGroup.get("field1");

      // when
      await service.watchDefaultValue(
        targetFormControl,
        {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "status",
              sourceReferenceField: "field2",
            },
          },
        },
        form,
      );

      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("field2").setValue("User:Test");
      // Await the asynchronous value change and dependent logic before asserting.
      await vi.advanceTimersByTimeAsync(0);

      expect(targetFormControl.value).toEqual(["ongoing"]);

      // PART 2:
      // check that array to array inheritance keeps the correct form also
      entity["status"] = ["status_1", "status_2"];
      form.formGroup.reset();

      await service.watchDefaultValue(
        targetFormControl,
        {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "status",
              sourceReferenceField: "field2",
            },
          },
        },
        form,
      );

      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("field2").setValue("User:Test");
      // Await the asynchronous value change and dependent logic before asserting.
      await vi.advanceTimersByTimeAsync(0);

      expect(targetFormControl.value).toEqual(["status_1", "status_2"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should detect when field is in sync with parent value", async () => {
    vi.useFakeTimers();
    try {
      const parentEntity = new Entity("Parent:1");
      parentEntity["category"] = "primary";
      mockEntityMapperService.load.mockReturnValue(
        Promise.resolve(parentEntity),
      );

      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "category",
              sourceReferenceField: "parent",
            },
          },
        },
      });

      form.entity["parent"] = parentEntity.getId();
      form.formGroup.get("field").setValue("primary");

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      const hint = defaultValueService.getDefaultValueUiHint(form, "field");

      expect(hint.isInSync).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should detect when field is not in sync with parent value", async () => {
    vi.useFakeTimers();
    try {
      const parentEntity = new Entity("Parent:1");
      parentEntity["category"] = "primary";
      mockEntityMapperService.load.mockReturnValue(
        Promise.resolve(parentEntity),
      );

      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "category",
              sourceReferenceField: "parent",
            },
          },
        },
      });

      form.entity["parent"] = parentEntity.getId();
      // the form is created from the new record
      form.entity["field"] = "secondary";
      form.formGroup.get("field").setValue("secondary");

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      const hint = defaultValueService.getDefaultValueUiHint(form, "field");

      expect(hint.isInSync).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should sync field value from parent when syncFromParentField is called", async () => {
    vi.useFakeTimers();
    try {
      const parentEntity = new Entity("Parent:1");
      parentEntity["category"] = "primary";
      mockEntityMapperService.load.mockReturnValue(
        Promise.resolve(parentEntity),
      );

      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "category",
              sourceReferenceField: "parent",
            },
          },
        },
      });

      form.entity["parent"] = parentEntity.getId();
      // the form is created from the new record
      form.entity["field"] = "secondary";
      form.formGroup.get("field").setValue("secondary");

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      const hint = defaultValueService.getDefaultValueUiHint(form, "field");

      expect(form.formGroup.get("field").value).toBe("secondary");
      expect(hint.isInSync).toBe(false);

      hint.syncFromParentField();

      expect(form.formGroup.get("field").value).toBe("primary");

      const updatedHint = defaultValueService.getDefaultValueUiHint(
        form,
        "field",
      );
      expect(updatedHint.isInSync).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should handle enum values with valueMapping in isInSync check", async () => {
    vi.useFakeTimers();
    try {
      const parentEntity = new Entity("Parent:1");
      parentEntity["status"] = "active";
      mockEntityMapperService.load.mockReturnValue(
        Promise.resolve(parentEntity),
      );

      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "status",
              sourceReferenceField: "parent",
              valueMapping: {
                active: "in-progress",
                finished: "completed",
              },
            },
          },
        },
      });

      form.entity["parent"] = parentEntity.getId();
      form.formGroup.get("field").setValue("in-progress");

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      const hint = defaultValueService.getDefaultValueUiHint(form, "field");

      expect(hint.isInSync).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should sync enum values with valueMapping when syncFromParentField is called", async () => {
    vi.useFakeTimers();
    try {
      const parentEntity = new Entity("Parent:1");
      parentEntity["status"] = "active";
      mockEntityMapperService.load.mockReturnValue(
        Promise.resolve(parentEntity),
      );

      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "status",
              sourceReferenceField: "parent",
              valueMapping: {
                active: "in-progress",
                finished: "completed",
              },
            },
          },
        },
      });

      form.entity["parent"] = parentEntity.getId();
      // the form is created from the new record
      form.entity["field"] = "wrong-value";
      form.formGroup.get("field").setValue("wrong-value");

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);

      const hint = defaultValueService.getDefaultValueUiHint(form, "field");

      expect(form.formGroup.get("field").value).toBe("wrong-value");
      expect(hint.isInSync).toBe(false);

      hint.syncFromParentField();

      expect(form.formGroup.get("field").value).toBe("in-progress");

      const updatedHint = defaultValueService.getDefaultValueUiHint(
        form,
        "field",
      );
      expect(updatedHint.isInSync).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each<
    [
      string | string[],
      (string | string[])[],
      { isInSync?: boolean; isEmpty?: boolean; noCommonValue?: string },
    ]
  >([
    ["Delhi", ["Delhi", "Delhi"], { isInSync: true }],
    [["x", "y"], [["y", "x"]], { isInSync: true }],
    ["Mumbai", ["Delhi", "Delhi"], { isInSync: false }],
    [
      "Delhi",
      ["Delhi", "Mumbai"],
      { isEmpty: true, noCommonValue: "conflict" },
    ],
    ["Delhi", [], { isEmpty: true }],
    [
      "Delhi",
      ["Delhi", "missing"],
      { isEmpty: true, noCommonValue: "unavailable" },
    ],
    ["Delhi", ["missing"], { isEmpty: true, noCommonValue: "unavailable" }],
    // like a single parent without value: the field can be reset to empty
    ["Delhi", [undefined, undefined], { isInSync: false }],
  ])(
    "should compare field value %j with the common value of several linked parents %j",
    async (currentValue, parentValues, expected) => {
      vi.useFakeTimers();
      try {
        const form = getDefaultInheritedForm({
          field: {
            defaultValue: {
              mode: "inherited-field",
              config: {
                sourceValueField: "foo",
                sourceReferenceField: "reference-1",
              },
            },
          },
        });
        form.entity._rev = "1-existing";
        form.formGroup
          .get("reference-1")
          .setValue(parentValues.map((_, i) => `Entity:${i}`));
        form.formGroup.get("field").setValue(currentValue);
        mockEntityMapperService.load.mockImplementation((_type, id) => {
          const value = parentValues[Number(id.split(":")[1])];
          if (value === "missing") {
            return Promise.reject({ status: 403 });
          }
          const parent = new Entity(id);
          parent["foo"] = value;
          return Promise.resolve(parent);
        });

        await initFormWithDefaultValues(defaultValueService, form);
        await vi.advanceTimersByTimeAsync(0);

        const hint = defaultValueService.getDefaultValueUiHint(form, "field");

        expect(hint).toMatchObject(expected);
        expect(hint.noCommonValue).toBe(expected.noCommonValue);
        if (expected.isInSync === false) {
          hint.syncFromParentField();
          expect(form.formGroup.get("field").value).toBe(parentValues[0]);
        }
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("should inherit the value of the latest selected parents into a new record, even if an earlier load finishes later", async () => {
    vi.useFakeTimers();
    try {
      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      const parentValues = { "Entity:A": "X", "Entity:B": "Y" };
      const pendingLoads: (() => void)[] = [];
      mockEntityMapperService.load.mockImplementation(
        (_type, id) =>
          new Promise((resolve) => {
            const parent = new Entity(id);
            parent["foo"] = parentValues[id];
            pendingLoads.push(() => resolve(parent));
          }),
      );

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);
      form.formGroup.get("reference-1").setValue(["Entity:A"]);
      form.formGroup.get("reference-1").setValue(["Entity:A", "Entity:B"]);

      // resolve the loads for [A, B] first, then the earlier one for [A]
      pendingLoads[1]();
      pendingLoads[2]();
      await vi.advanceTimersByTimeAsync(0);
      pendingLoads[0]();
      await vi.advanceTimersByTimeAsync(0);

      expect(form.formGroup.get("field").value).toBeUndefined();
      expect(
        defaultValueService.getDefaultValueUiHint(form, "field"),
      ).toMatchObject({ isEmpty: true, noCommonValue: "conflict" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("should update the hint once the newly linked parents are loaded, without another change of the form", async () => {
    vi.useFakeTimers();
    try {
      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      form.entity._rev = "1-existing";
      form.formGroup.get("reference-1").setValue(["Entity:A"]);
      form.formGroup.get("field").setValue("X");
      const parentValues = { "Entity:A": "X", "Entity:B": "Y" };
      let resolveLoadOfB: () => void;
      mockEntityMapperService.load.mockImplementation((_type, id) => {
        const parent = new Entity(id);
        parent["foo"] = parentValues[id];
        if (id === "Entity:B") {
          return new Promise(
            (resolve) => (resolveLoadOfB = () => resolve(parent)),
          );
        }
        return Promise.resolve(parent);
      });
      await initFormWithDefaultValues(defaultValueService, form);
      const hint = computed(() =>
        defaultValueService.getDefaultValueUiHint(form, "field"),
      );
      expect(hint().isInSync).toBe(true);

      form.formGroup.get("reference-1").setValue(["Entity:A", "Entity:B"]);
      await vi.advanceTimersByTimeAsync(0);
      expect(hint()).toMatchObject({ isEmpty: true, isLoading: true });
      expect(hint().syncFromParentField).toBeUndefined();

      resolveLoadOfB();
      await vi.advanceTimersByTimeAsync(0);
      expect(hint()).toMatchObject({
        isEmpty: true,
        noCommonValue: "conflict",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("should not show a hint in a form whose inherited values are not loaded (created without default values)", () => {
    const form = getDefaultInheritedForm({
      field: {
        defaultValue: {
          mode: "inherited-field",
          config: {
            sourceValueField: "foo",
            sourceReferenceField: "reference-1",
          },
        },
      },
    });
    form.entity._rev = "1-existing";
    form.formGroup.get("reference-1").setValue("Entity:0");

    expect(
      defaultValueService.getDefaultValueUiHint(form, "field"),
    ).toBeUndefined();
  });

  it("should load the linked parents again only when the linked records change, not on every change of the form", async () => {
    vi.useFakeTimers();
    try {
      const form = getDefaultInheritedForm({
        field: {
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceValueField: "foo",
              sourceReferenceField: "reference-1",
            },
          },
        },
      });
      form.entity._rev = "1-existing";
      form.formGroup.get("reference-1").setValue(["Entity:0", "Entity:1"]);
      mockEntityMapperService.load.mockImplementation((_type, id) => {
        const parent = new Entity(id);
        parent["foo"] = "Delhi";
        return Promise.resolve(parent);
      });

      await initFormWithDefaultValues(defaultValueService, form);
      await vi.advanceTimersByTimeAsync(0);
      expect(mockEntityMapperService.load).toHaveBeenCalledTimes(2);

      form.formGroup.get("field2").setValue("typing");
      await vi.advanceTimersByTimeAsync(0);
      expect(mockEntityMapperService.load).toHaveBeenCalledTimes(2);

      form.formGroup
        .get("reference-1")
        .setValue(["Entity:0", "Entity:1", "Entity:2"]);
      await vi.advanceTimersByTimeAsync(0);
      expect(mockEntityMapperService.load).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("field collecting the values of all linked records", () => {
    async function initCollectingForm(
      currentValue: string[],
      linkedRecordValues: string[][],
      aggregation: "add" | "replace" = "add",
      { isNew = false, withDefaultValues = true, sourceType = "Entity" } = {},
    ) {
      TestBed.inject(EntityRegistry).set("Entity", Entity);
      const form = getDefaultInheritedForm({
        parent: { dataType: "entity", additional: "Entity", isArray: true },
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceReferenceEntity: sourceType,
              sourceReferenceField: "parent",
              sourceValueField: "category",
              aggregation,
            },
          },
        },
      });
      form.entity._rev = isNew ? undefined : "1-existing";
      form.entity["parent"] = "Entity:own-parent";
      form.formGroup.get("field").setValue(currentValue);

      const linkedRecords = linkedRecordValues.map((values, i) => {
        const record = new Entity();
        record["parent"] =
          i === 0 ? [form.entity.getId(), "Entity:other"] : form.entity.getId();
        record["category"] = values;
        return record;
      });
      // the index returns only the records linking to the entity
      mockIndexing.queryIndexDocs.mockResolvedValue(linkedRecords);

      if (withDefaultValues) {
        await initFormWithDefaultValues(defaultValueService, form);
      }
      return form;
    }

    it.each([
      [["a", "b"], [["b"], ["a"]], true],
      [["a", "b", "manual"], [["a"], ["b"]], false],
      [["a"], [["a"], ["a", "b"]], false],
    ])(
      "current %j with linked records %j is in sync: %s",
      async (currentValue, linkedRecordValues, expectedInSync) => {
        const form = await initCollectingForm(currentValue, linkedRecordValues);

        const hint = defaultValueService.getDefaultValueUiHint(form, "field");

        expect(hint.isCollectedFromLinkedRecords).toBe(true);
        expect(hint.isInSync).toBe(expectedInSync);
      },
    );

    it("should replace the value with the values of all linked records on sync", async () => {
      const form = await initCollectingForm(
        ["a", "stale"],
        [
          ["a", "b"],
          ["b", "c"],
        ],
      );

      defaultValueService
        .getDefaultValueUiHint(form, "field")
        .syncFromParentField();

      expect(form.formGroup.get("field").value).toEqual(["a", "b", "c"]);
      expect(
        defaultValueService.getDefaultValueUiHint(form, "field").isInSync,
      ).toBe(true);
    });

    it("should only show where the values come from without values of linked records", async () => {
      const form = await initCollectingForm(["manual"], []);

      expect(defaultValueService.getDefaultValueUiHint(form, "field")).toEqual({
        inheritedFromField: "parent",
        isEmpty: true,
        updatedFromType: "Entity",
      });
    });

    it.each([
      [
        "a saved record",
        {},
        {
          inheritedFromField: "parent",
          isEmpty: true,
          updatedFromType: "Entity",
        },
      ],
      [
        "a new record, which no records link to yet",
        { isNew: true },
        undefined,
      ],
      [
        "a form without default values (e.g. when merging records)",
        { withDefaultValues: false },
        undefined,
      ],
      [
        "a source type that is no longer configured",
        { sourceType: "RemovedType" },
        undefined,
      ],
    ])(
      "shows where the value of an automation rule replacing the value comes from, without loading the linked records: %s",
      async (_, options, expected) => {
        const form = await initCollectingForm(
          ["a"],
          [["b"]],
          "replace",
          options,
        );

        expect(
          defaultValueService.getDefaultValueUiHint(form, "field"),
        ).toEqual(expected);
        expect(mockIndexing.queryIndexDocs).not.toHaveBeenCalled();
      },
    );

    it("should not load the record's own parent for an automation rule", async () => {
      await initCollectingForm(["a"], [["a"]]);

      expect(mockEntityMapperService.load).not.toHaveBeenCalled();
    });
  });

  describe("copying the value of the parent into new records", () => {
    async function initNewRecordForm(
      ruleConfig: Partial<DefaultValueConfigInheritedField>,
      linkedParentId = "Entity:parent",
      parentFieldLinks: string | string[] = "Entity",
    ) {
      TestBed.inject(EntityRegistry).set("Entity", Entity);
      const parent = new Entity("Entity:parent");
      parent["field"] = ["a", "b"];
      parent["category"] = ["not-copied"];
      mockEntityMapperService.load.mockImplementation(async (_, id) => {
        if (id !== parent.getId()) {
          throw new Error("not readable");
        }
        return parent;
      });

      const form = getDefaultInheritedForm({
        parent: { dataType: "entity", additional: parentFieldLinks },
        field: {
          isArray: true,
          defaultValue: {
            mode: "inherited-field",
            config: {
              sourceReferenceEntity: "Entity",
              sourceReferenceField: "parent",
              sourceValueField: "category",
              aggregation: "add",
              ...ruleConfig,
            },
          },
        },
      });
      form.entity["parent"] = linkedParentId;

      await initFormWithDefaultValues(defaultValueService, form);
      return form;
    }

    it.each<{
      rule: string;
      config: Partial<DefaultValueConfigInheritedField>;
      parentFieldLinks?: string[];
      expected: string[] | null;
    }>([
      {
        rule: "copies to new records",
        config: { copyToNewRecords: true },
        expected: ["a", "b"],
      },
      { rule: "does not copy", config: {}, expected: null },
      {
        rule: "collects from another type",
        config: { copyToNewRecords: true, sourceReferenceEntity: "Other" },
        expected: null,
      },
      {
        rule: "copies to new records, with a parent field that also links another type,",
        config: { copyToNewRecords: true },
        parentFieldLinks: ["Entity", "Other"],
        expected: null,
      },
    ])(
      "new record with rule that $rule starts with $expected",
      async ({ config, parentFieldLinks, expected }) => {
        const form = await initNewRecordForm(
          config,
          undefined,
          parentFieldLinks,
        );

        expect(form.formGroup.get("field").value ?? null).toEqual(expected);
      },
    );

    it("shows that the parent's value is unavailable", async () => {
      const form = await initNewRecordForm(
        { copyToNewRecords: true },
        "Entity:unreadable",
      );

      expect(
        defaultValueService.getDefaultValueUiHint(form, "field")?.noCommonValue,
      ).toBe("unavailable");
    });

    it.each(["add", "replace"] as const)(
      "shows the parent's value as hint only while the record is new (aggregation %s)",
      async (aggregation) => {
        const form = await initNewRecordForm({
          copyToNewRecords: true,
          aggregation,
        });
        expect(
          defaultValueService.getDefaultValueUiHint(form, "field")?.isInSync,
        ).toBe(true);

        form.entity._rev = "1-saved";

        expect(
          defaultValueService.getDefaultValueUiHint(form, "field")
            ?.syncFromParentField,
        ).toBeUndefined();
      },
    );
  });

  describe("inheriting into new records outside a form (e.g. imported)", () => {
    const north = Object.assign(new InheritingParent("north"), {
      region: "north",
    });
    const south = Object.assign(new InheritingParent("south"), {
      region: "south",
    });

    it.each([
      ["a new record takes the value of its parent", [north], {}, "north"],
      ["a new record keeps its own value", [north], { region: "own" }, "own"],
      [
        "an existing record is not changed",
        [north],
        { _rev: "1-existing" },
        undefined,
      ],
      [
        "a new record stays empty if its parents differ",
        [north, south],
        {},
        undefined,
      ],
    ])("%s", async (_, parents, values, expected) => {
      const parentsById = new Map(parents.map((p) => [p.getId(), p]));
      mockEntityMapperService.load.mockImplementation(async (_type, id) =>
        parentsById.get(id),
      );
      const child = Object.assign(new InheritingChild(), {
        parent: parents.map((p) => p.getId()),
        ...values,
      });

      await service.inheritIntoNewRecords([child]);

      expect(child.region).toBe(expected);
    });

    it("copies the parent's value into a new record for a copy rule", async () => {
      const parent = Object.assign(new CopyingAction("parent"), {
        schools: ["s1", "s2"],
      });
      mockEntityMapperService.load.mockResolvedValue(parent);
      const subAction = Object.assign(new CopyingAction(), {
        parentAction: parent.getId(),
      });

      await service.inheritIntoNewRecords([subAction]);

      expect(subAction.schools).toEqual(["s1", "s2"]);
    });

    it("loads the parents shared by many records once", async () => {
      mockEntityMapperService.load.mockResolvedValue(north);
      const children = [1, 2, 3].map(() =>
        Object.assign(new InheritingChild(), { parent: north.getId() }),
      );

      await service.inheritIntoNewRecords(children);

      expect(children.map((c) => c.region)).toEqual([
        "north",
        "north",
        "north",
      ]);
      expect(mockEntityMapperService.load).toHaveBeenCalledTimes(1);
    });

    it("loads the parents of all records at once instead of one after another", async () => {
      let releaseLoads: () => void;
      const loadsReleased = new Promise<void>((resolve) => {
        releaseLoads = resolve;
      });
      const parentsById = new Map([north, south].map((p) => [p.getId(), p]));
      mockEntityMapperService.load.mockImplementation(async (_type, id) => {
        await loadsReleased;
        return parentsById.get(id);
      });
      const children = [north, south].map((parent) =>
        Object.assign(new InheritingChild(), { parent: parent.getId() }),
      );

      const inheriting = service.inheritIntoNewRecords(children);
      await vi.waitFor(() =>
        expect(mockEntityMapperService.load).toHaveBeenCalledTimes(2),
      );
      releaseLoads();
      await inheriting;

      expect(children.map((c) => c.region)).toEqual(["north", "south"]);
    });
  });
});
