/*
 *     This file is part of ndb-core.
 *
 *     ndb-core is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     ndb-core is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU General Public License for more details.
 *
 *     You should have received a copy of the GNU General Public License
 *     along with ndb-core.  If not, see <http://www.gnu.org/licenses/>.
 */

import { Entity } from "../model/entity";
import { TestBed, waitForAsync } from "@angular/core/testing";
import { EntitySchemaService } from "./entity-schema.service";
import { DatabaseField } from "../database-field.decorator";
import { DefaultDatatype } from "../default-datatype/default.datatype";
import { EntitySchemaField } from "./entity-schema-field";
import { ConfigurableEnumService } from "../../basic-datatypes/configurable-enum/configurable-enum.service";
import { ConfigurableEnumDatatype } from "../../basic-datatypes/configurable-enum/configurable-enum-datatype/configurable-enum.datatype";
import { defaultInteractionTypes } from "../../config/default-config/default-interaction-types";
import { SyncStateSubject } from "app/core/session/session-type";
import { CurrentUserSubject } from "app/core/session/current-user-subject";
import { entityRegistry, EntityRegistry } from "../database-entity.decorator";
import { UserAdminService } from "app/core/user/user-admin-service/user-admin.service";
import { FileService } from "app/features/file/file.service";
import { of } from "rxjs";
import { Logging } from "../../logging/logging.service";
import { StringDatatype } from "../../basic-datatypes/string/string.datatype";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";

describe("EntitySchemaService", () => {
  let service: EntitySchemaService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        EntitySchemaService,
        // only the datatypes these tests exercise, rather than a whole module
        { provide: DefaultDatatype, useClass: StringDatatype, multi: true },
        { provide: DefaultDatatype, useClass: DateDatatype, multi: true },
      ],
    });
    service = TestBed.inject(EntitySchemaService);
  });

  it("should use datatype service transform methods to converts values", function () {
    class TestEntity extends Entity {
      @DatabaseField()
      aString: string;
    }

    const id = "test1";
    const entity = new TestEntity(id);

    const data = {
      _id: "test2",
      aString: 192,
    };
    service.loadDataIntoEntity(entity, data);

    expect(entity.aString).toEqual("192");

    const rawData = service.transformEntityToDatabaseFormat(entity);
    expect(rawData.aString).toEqual("192");
  });

  it("should keep 'null' as value if explicitly set", () => {
    class TestEntity extends Entity {
      @DatabaseField()
      aString: string;
    }

    const entity = new TestEntity();

    const data = {
      _id: entity.getId(),
      aString: null,
    };
    service.loadDataIntoEntity(entity, data);

    expect(entity.aString).toEqual(null);

    const rawData = service.transformEntityToDatabaseFormat(entity);
    expect(rawData.aString).toEqual(null);
  });

  it("should return the directly defined component name for viewing and editing a property", () => {
    class Test extends Entity {
      @DatabaseField({
        dataType: "month",
        viewComponent: "DisplayDate",
        editComponent: "EditDate",
      })
      month: Date;
    }

    const viewComponent = service.getComponent(
      Test.schema.get("month"),
      "view",
    );
    const editComponent = service.getComponent(
      Test.schema.get("month"),
      "edit",
    );

    expect(viewComponent).toEqual("DisplayDate");
    expect(editComponent).toEqual("EditDate");
  });

  it("should return the display component of the datatype if no other is defined", () => {
    class Test extends Entity {
      @DatabaseField()
      dateProperty: Date;
    }

    const displayComponent = service.getComponent(
      Test.schema.get("dateProperty"),
      "view",
    );

    expect(displayComponent).toEqual("DisplayDate");
  });

  it("should return the default datatype no type is specified", () => {
    const dataType = service.getDatatypeOrDefault(undefined);
    expect(dataType).toBeInstanceOf(DefaultDatatype);
  });

  it("should fall back to the default datatype/component (not throw) for an unresolvable dataType, logging only once across all call sites", () => {
    const debugSpy = vi.spyOn(Logging, "debug").mockImplementation(() => {});
    const warnSpy = vi.spyOn(Logging, "warn").mockImplementation(() => {});
    try {
      class TestEntity extends Entity {
        @DatabaseField({ dataType: "invalidDataType" })
        aField: any;
      }

      expect(service.getDatatypeOrDefault("invalidDataType")).toBeInstanceOf(
        DefaultDatatype,
      );

      const schemaField: EntitySchemaField = {
        id: "aField",
        dataType: "invalidDataType",
      };
      let editComponent: string;
      expect(
        () => (editComponent = service.getComponent(schemaField, "edit")),
      ).not.toThrow();
      expect(editComponent).toEqual(new DefaultDatatype().editComponent);

      for (let i = 0; i < 3; i++) {
        const entity = new TestEntity();
        const data = { _id: entity.getId(), aField: "value" + i };
        expect(() => service.loadDataIntoEntity(entity, data)).not.toThrow();
        expect(entity.aField).toEqual("value" + i);
      }

      // a config problem (admins are warned when saving the config), not reported remotely;
      // repeated occurrences of the same unresolvable dataType are deduped to a single log
      expect(warnSpy).not.toHaveBeenCalled();
      expect(
        debugSpy.mock.calls.filter(([msg]) =>
          String(msg).startsWith("Unknown dataType"),
        ),
      ).toHaveLength(1);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("should throw an error if data type does not exist and failSilently is explicitly false", () => {
    expect(() =>
      service.getDatatypeOrDefault("invalidDataType", false),
    ).toThrowError();
  });

  describe("addSchemaToFormField", () => {
    it.each([
      // a view changing one setting keeps the others configured on the field
      [
        { maxFileSize: 5, acceptedTypes: ["pdf"] },
        { maxFileSize: 1 },
        { maxFileSize: 1, acceptedTypes: ["pdf"] },
      ],
      // formats without individual settings have nothing to combine and replace as a whole
      ["status-options", "other-options", "other-options"],
      ["status-options", { enumId: "other" }, { enumId: "other" }],
      [["Child"], ["School"], ["School"]],
      // a view that configures nothing keeps what the field configures
      [{ enumId: "status-options" }, undefined, { enumId: "status-options" }],
    ])(
      "overrides the additional of a field (%j) with the one of a view (%j)",
      (schemaAdditional, fieldAdditional, expected) => {
        const field = service.addSchemaToFormField(
          { id: "test", additional: fieldAdditional },
          { dataType: "string", additional: schemaAdditional },
        );

        expect(field.additional).toEqual(expected);
      },
    );

    it("does not change the schema it extends a field config from", () => {
      const propertySchema = {
        dataType: "string",
        additional: { maxFileSize: 5 },
      };

      service.addSchemaToFormField(
        { id: "test", additional: { maxFileSize: 1 } },
        propertySchema,
      );

      expect(propertySchema.additional).toEqual({ maxFileSize: 5 });
    });
  });
});

export function testDatatype<D extends DefaultDatatype>(
  dataType: D | (new (params: any) => D),
  objectValue,
  databaseValue,
  additionalSchemaFieldConfig?: any,
  additionalProviders?: any[],
) {
  let entitySchemaService: EntitySchemaService;
  let mockFileService: any;
  describe("test datatype", () => {
    mockFileService = {
      uploadFile: vi.fn(),
      loadFile: vi.fn(),
      removeFile: vi.fn(),
    };
    mockFileService.loadFile.mockReturnValue(of("success"));
    beforeEach(waitForAsync(() => {
      additionalProviders = additionalProviders || [];
      if (dataType instanceof DefaultDatatype) {
        additionalProviders.push({
          provide: DefaultDatatype,
          useValue: dataType,
          multi: true,
        });
      } else {
        additionalProviders.push({
          provide: DefaultDatatype,
          useClass: dataType,
          multi: true,
        });
      }

      TestBed.configureTestingModule({
        providers: [
          EntitySchemaService,
          ...additionalProviders,
          SyncStateSubject,
          CurrentUserSubject,
          {
            provide: EntityRegistry,
            useValue: entityRegistry,
          },
          { provide: FileService, useValue: mockFileService },

          UserAdminService,
        ],
      });

      entitySchemaService = TestBed.inject(EntitySchemaService);
    }));

    class TestEntity extends Entity {
      @DatabaseField({
        dataType: (dataType as DefaultDatatype | typeof DefaultDatatype)
          .dataType,
        additional: additionalSchemaFieldConfig,
      })
      field;
    }

    it("should convert to database format", () => {
      const entity = new TestEntity();
      entity.field = objectValue;

      const rawData =
        entitySchemaService.transformEntityToDatabaseFormat(entity);
      expect(rawData.field).toEqual(databaseValue);
    });

    it("should convert from database to entity format", () => {
      const data = {
        field: databaseValue,
      };
      const loadedEntity = new TestEntity();
      entitySchemaService.loadDataIntoEntity(loadedEntity, data);

      expect(loadedEntity.field).toEqual(objectValue);
    });
  });

  describe("Schema transforms arrays", () => {
    const schema: EntitySchemaField = {
      dataType: "configurable-enum",
      isArray: true,
      additional: "test",
    };
    let entitySchemaService: EntitySchemaService;

    beforeEach(waitForAsync(() => {
      TestBed.configureTestingModule({
        providers: [
          EntitySchemaService,
          // only the datatype these tests exercise, rather than a whole module - this
          // block runs inside every spec calling testDatatype(), so importing
          // MockedTestingModule here booted the AppModule in all of them
          {
            provide: DefaultDatatype,
            useClass: ConfigurableEnumDatatype,
            multi: true,
          },
          {
            provide: ConfigurableEnumService,
            useValue: { getEnumValues: () => defaultInteractionTypes },
          },
        ],
      });
      entitySchemaService = TestBed.inject(EntitySchemaService);
    }));

    it("should transform enums inside arrays", () => {
      const value = defaultInteractionTypes.map(({ id }) => id);

      const obj = entitySchemaService.valueToEntityFormat(value, schema, null);

      expect(obj).toEqual(defaultInteractionTypes);

      const db = entitySchemaService.valueToDatabaseFormat(obj, schema, null);

      expect(db).toEqual(value);
    });

    it("should automatically wrap value into array (and transform to inner type) if not an array yet", () => {
      const value = defaultInteractionTypes[1].id;

      const obj = entitySchemaService.valueToEntityFormat(
        value as any,
        schema,
        null,
      );

      expect(obj).toEqual([defaultInteractionTypes[1]]);
    });

    it.skip("should transform empty values as an empty array", () => {
      // TODO: if removing this behavior (previously part of array.datatype) does not break anything, it seems cleaner not to do special handling for this
      // --> remove test after e2e testing

      let obj = entitySchemaService.valueToEntityFormat(
        undefined,
        schema,
        null,
      );
      expect(obj).toEqual([]);

      obj = entitySchemaService.valueToEntityFormat("" as any, schema, null);
      expect(obj).toEqual([]);
    });
  });
}
