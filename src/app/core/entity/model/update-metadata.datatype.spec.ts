import { testDatatype } from "../schema/entity-schema.service.test-utils";
import { UpdateMetadataDatatype } from "./update-metadata.datatype";
import { UpdateMetadata } from "./update-metadata";
import moment from "moment";
import { DefaultDatatype } from "../default-datatype/default.datatype";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";
import { StringDatatype } from "../../basic-datatypes/string/string.datatype";
import { TestBed } from "@angular/core/testing";
import { EntitySchemaService } from "../schema/entity-schema.service";
import { EntityMapperService } from "../entity-mapper/entity-mapper.service";

describe("Schema data type: update-metadata", () => {
  testDatatype(
    UpdateMetadataDatatype,
    new UpdateMetadata("tester", moment("2023-12-06T14:25:43.976Z").toDate()),
    {
      by: "tester",
      at: moment("2023-12-06T14:25:43.976Z").toDate(), // DateDatatype currently does not explicitly convert to ISO or any database format
    },
    undefined,
    [
      { provide: DefaultDatatype, useClass: DateDatatype, multi: true },
      { provide: DefaultDatatype, useClass: StringDatatype, multi: true },
    ],
  );

  it("sorts by the date of the update, newest first", () => {
    TestBed.configureTestingModule({ providers: [EntitySchemaService] });
    const datatype = TestBed.runInInjectionContext(
      () => new UpdateMetadataDatatype(),
    );
    const at = moment("2023-12-06T14:25:43.976Z").toDate();

    expect(datatype.sortValue(new UpdateMetadata("tester", at))).toBe(
      at.getTime(),
    );
    expect(datatype.sortValue(undefined)).toBeUndefined();
    expect(datatype.defaultSortDirection).toBe("desc");
  });

  describe("export of the user", () => {
    let datatype: UpdateMetadataDatatype;
    let entityMapper: { load: ReturnType<typeof vi.fn> };

    async function exportUser(metadata: UpdateMetadata) {
      const userColumn = datatype
        .getExportColumns({ id: "updated", label: "Last updated" })
        .find((column) => column.keySuffix === "_by");
      return userColumn.resolveValue(metadata, undefined);
    }

    beforeEach(() => {
      entityMapper = { load: vi.fn() };
      TestBed.configureTestingModule({
        providers: [
          EntitySchemaService,
          UpdateMetadataDatatype,
          { provide: EntityMapperService, useValue: entityMapper },
          { provide: DefaultDatatype, useClass: DateDatatype, multi: true },
          { provide: DefaultDatatype, useClass: StringDatatype, multi: true },
        ],
      });
      datatype = TestBed.inject(UpdateMetadataDatatype);
    });

    it.each([
      [
        "the name of the user",
        "User:alice",
        { toString: () => "Alice" },
        "Alice",
      ],
      [
        "the id of a user that does not exist anymore",
        "User:alice",
        undefined,
        "User:alice",
      ],
      [
        "the name of a user stored by login name only",
        "alice",
        { toString: () => "Alice" },
        "Alice",
      ],
      [
        "the login name of a user that does not exist anymore",
        "alice",
        undefined,
        "alice",
      ],
    ])("exports %s", async (_description, storedId, user, expected) => {
      entityMapper.load.mockResolvedValue(user);

      expect(await exportUser(new UpdateMetadata(storedId))).toBe(expected);
      expect(entityMapper.load).toHaveBeenCalledWith("User", storedId);
    });

    it("exports nothing for a record without a user", async () => {
      expect(await exportUser(new UpdateMetadata(undefined))).toBe("");
      expect(entityMapper.load).not.toHaveBeenCalled();
    });
  });
});
