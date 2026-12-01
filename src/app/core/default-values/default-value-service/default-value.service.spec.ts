import { TestBed } from "@angular/core/testing";
import { CurrentUserSubject } from "../../session/current-user-subject";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { DefaultValueService } from "./default-value.service";
import { DynamicPlaceholderValueService } from "../x-dynamic-placeholder/dynamic-placeholder-value.service";
import { ConfigurableEnumService } from "../../basic-datatypes/configurable-enum/configurable-enum.service";
import { DefaultDatatype } from "../../entity/default-datatype/default.datatype";
import { ConfigurableEnumDatatype } from "../../basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype";
import { DefaultValueStrategy } from "../default-value-strategy.interface";
import { StaticDefaultValueService } from "../x-static/static-default-value.service";
import { SyncStateSubject } from "app/core/session/session-type";
import {
  entityRegistry,
  EntityRegistry,
} from "app/core/entity/database-entity.decorator";
import { EntityAbility } from "app/core/permissions/ability/entity-ability";
import {
  cleanUpTemporarySchemaFields,
  getDefaultInheritedForm,
  initFormWithDefaultValues,
  testDefaultValueCase,
} from "./default-value.service.test-utils";

describe("DefaultValueService", () => {
  let service: DefaultValueService;
  let mockInheritedValueService: any;

  const staticDefault: EntitySchemaField = {
    defaultValue: {
      mode: "static",
      config: { value: "default_value" },
    },
  };

  beforeEach(() => {
    mockInheritedValueService = {
      mode: "inherited-field",
      getDefaultValue: vi.fn().mockResolvedValue(undefined),
      watchDefaultValue: vi.fn(),
      initEntityForm: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: DefaultDatatype,
          useClass: ConfigurableEnumDatatype,
          multi: true,
        },
        CurrentUserSubject,
        {
          provide: DefaultValueStrategy,
          useClass: StaticDefaultValueService,
          multi: true,
        },
        {
          provide: DefaultValueStrategy,
          useClass: DynamicPlaceholderValueService,
          multi: true,
        },
        {
          provide: DefaultValueStrategy,
          useValue: mockInheritedValueService,
          multi: true,
        },
        {
          provide: EntityRegistry,
          useValue: entityRegistry,
        },
        ConfigurableEnumService,
        SyncStateSubject,
        EntityAbility,
      ],
    });
    service = TestBed.inject(DefaultValueService);
  });

  afterEach(() => {
    cleanUpTemporarySchemaFields();
  });

  it.each<[string, EntitySchemaField]>([
    ["single value", {}],
    ["array with a single value", { isArray: true }],
  ])(
    "should transform a configurable-enum default value to the entity format (%s)",
    async (_, fieldConfig) => {
      const enumId = "genders";
      const testEnumValue = { id: "M", label: "male" };
      const enumService = TestBed.inject(ConfigurableEnumService);
      vi.spyOn(enumService, "getEnumValues").mockImplementation((id) =>
        id === enumId ? [testEnumValue] : [],
      );

      await testDefaultValueCase(
        service,
        {
          ...fieldConfig,
          dataType: "configurable-enum",
          additional: enumId,
          defaultValue: { mode: "static", config: { value: "M" } },
        },
        fieldConfig.isArray ? [testEnumValue] : testEnumValue,
      );
    },
  );

  it("should set 'static' default value to the new record", () => {
    return testDefaultValueCase(service, staticDefault, "default_value");
  });

  it.each<[string, EntitySchemaField, unknown]>([
    ["single value", {}, "pre-filled"],
    ["array", { isArray: true }, ["pre-filled"]],
    ["false", {}, false],
    ["zero", {}, 0],
  ])(
    "should not overwrite a value already set on the new record (%s)",
    async (_, fieldConfig, existingValue) => {
      const form = getDefaultInheritedForm({
        field: { ...staticDefault, ...fieldConfig },
      });
      form.entity["field"] = existingValue;

      const fieldsWithDefaultValue = await service.applyDefaultValues(
        form.entity,
        form.fieldConfigs,
      );

      expect(form.entity["field"]).toEqual(existingValue);
      expect(fieldsWithDefaultValue).toEqual([]);
    },
  );

  it("should do nothing, if entity is not new", async () => {
    const form = getDefaultInheritedForm({ field: staticDefault });
    form.entity["_rev"] = "1"; // mark as "not new"

    await initFormWithDefaultValues(service, form);

    expect(form.entity["field"]).toBeUndefined();
  });

  it("should only use the strategy of the configured mode", async () => {
    const strategies: DefaultValueStrategy[] = TestBed.inject(
      DefaultValueStrategy,
    ) as any;
    const dynamicStrategySpy = vi.spyOn(
      strategies.find((s) => s instanceof DynamicPlaceholderValueService),
      "getDefaultValue",
    );
    const staticStrategySpy = vi.spyOn(
      strategies.find((s) => s instanceof StaticDefaultValueService),
      "getDefaultValue",
    );

    await testDefaultValueCase(
      service,
      { defaultValue: { mode: "dynamic", config: { value: "x" } } },
      undefined,
    );

    expect(dynamicStrategySpy).toHaveBeenCalled();
    expect(staticStrategySpy).not.toHaveBeenCalled();
  });

  it("should keep updating only the fields of a new record that were empty before their default value was set", async () => {
    const inheritedDefault: EntitySchemaField = {
      defaultValue: {
        mode: "inherited-field",
        config: {
          sourceValueField: "foo",
          sourceReferenceField: "reference-1",
        },
      },
    };
    const form = getDefaultInheritedForm({
      field: inheritedDefault,
      field2: inheritedDefault,
    });
    form.entity["field2"] = "pre-filled";

    await initFormWithDefaultValues(service, form);

    expect(mockInheritedValueService.initEntityForm).toHaveBeenCalledWith(form);
    expect(mockInheritedValueService.watchDefaultValue).toHaveBeenCalledTimes(
      1,
    );
    expect(mockInheritedValueService.watchDefaultValue).toHaveBeenCalledWith(
      form.formGroup.get("field"),
      expect.objectContaining({ id: "field" }),
      form,
    );
  });

  it("should still set the other default values, if one cannot be calculated", async () => {
    mockInheritedValueService.getDefaultValue.mockRejectedValue(
      new Error("bug"),
    );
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
      field2: staticDefault,
    });

    await service.applyDefaultValues(form.entity, form.fieldConfigs);

    expect(form.entity["field2"]).toBe("default_value");
  });
});
