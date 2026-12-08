import { TestBed } from "@angular/core/testing";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { ConfigurableEnumService } from "#src/app/core/basic-datatypes/configurable-enum/configurable-enum.service";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { mockMatDialogRef } from "#src/app/utils/test-utils/dialog-mocks";
import { DefaultValueConfigInheritedField } from "../../inherited-field-config";
import {
  AutomatedFieldMappingComponent,
  AutomatedFieldMappingDialogData,
} from "./automated-field-mapping.component";

describe("AutomatedFieldMappingComponent", () => {
  function saveRule(
    value: DefaultValueConfigInheritedField,
    copyToNewRecords?: boolean,
  ): DefaultValueConfigInheritedField {
    const dialogRef = mockMatDialogRef();
    const data: AutomatedFieldMappingDialogData = {
      currentEntityType: TestEntity,
      currentField: { id: "other", isArray: true },
      sourceValueEntityType: TestEntity,
      value,
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: ConfigurableEnumService, useValue: {} },
        { provide: EntitySchemaService, useValue: {} },
      ],
    });

    const component = TestBed.runInInjectionContext(
      () => new AutomatedFieldMappingComponent(),
    );
    if (copyToNewRecords !== undefined) {
      component.copyToNewRecords.set(copyToNewRecords);
    }
    component.save();

    return dialogRef.close.mock.calls[0][0];
  }

  it.each([
    {
      rule: "from records of the same type, kept switched on",
      sourceReferenceEntity: TestEntity.ENTITY_TYPE,
      enabled: undefined,
      expected: true,
    },
    {
      rule: "from records of the same type, switched off",
      sourceReferenceEntity: TestEntity.ENTITY_TYPE,
      enabled: false,
      expected: undefined,
    },
    {
      rule: "from records of the same type, whose reference field links other types",
      sourceReferenceEntity: TestEntity.ENTITY_TYPE,
      sourceReferenceField: "refMixed",
      enabled: true,
      expected: undefined,
    },
    {
      rule: "from records of another type",
      sourceReferenceEntity: "Other",
      enabled: true,
      expected: undefined,
    },
    {
      rule: "inheriting from a linked parent",
      sourceReferenceEntity: undefined,
      enabled: true,
      expected: undefined,
    },
  ] as {
    rule: string;
    sourceReferenceEntity: string | undefined;
    sourceReferenceField?: string;
    enabled: boolean | undefined;
    expected: boolean | undefined;
  }[])(
    "saves copyToNewRecords of a rule $rule as $expected",
    ({ sourceReferenceEntity, sourceReferenceField, enabled, expected }) => {
      const saved = saveRule(
        {
          sourceReferenceEntity,
          sourceReferenceField: sourceReferenceField ?? "ref",
          sourceValueField: "other",
          copyToNewRecords: true,
        },
        enabled,
      );

      expect(saved.copyToNewRecords).toBe(expected);
    },
  );
});
