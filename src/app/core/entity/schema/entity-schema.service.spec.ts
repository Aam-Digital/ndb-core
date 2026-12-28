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
import { TestBed } from "@angular/core/testing";
import { EntitySchemaService } from "./entity-schema.service";
import { DatabaseField } from "../database-field.decorator";
import { DefaultDatatype } from "../default-datatype/default.datatype";
import { EntitySchemaField } from "./entity-schema-field";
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

  it.each([
    ["undefined", undefined],
    ["an empty text", ""],
  ])("keeps %s of a multi-value field empty in both formats", (_, value) => {
    const schemaField: EntitySchemaField = {
      dataType: "string",
      isArray: true,
    };

    expect(service.valueToEntityFormat(value, schemaField)).toEqual([]);
    expect(service.valueToDatabaseFormat(value, schemaField)).toBeUndefined();
  });

  it("should throw an error if data type does not exist and failSilently is explicitly false", () => {
    expect(() =>
      service.getDatatypeOrDefault("invalidDataType", false),
    ).toThrowError();
  });
});
