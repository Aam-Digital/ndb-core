import { databaseError } from "../../database/pouchdb/database-exception";
import { TestBed } from "@angular/core/testing";
import { DownloadService } from "./download.service";
import { EXPORT_BATCH_SIZE } from "../readable-entity-name";
import { DataTransformationService } from "../data-transformation-service/data-transformation.service";
import {
  DatabaseEntity,
  EntityRegistry,
} from "../../entity/database-entity.decorator";
import { Entity } from "../../entity/model/entity";

import { DatabaseField } from "../../entity/database-field.decorator";
import moment from "moment";
import { EntityMapperService } from "app/core/entity/entity-mapper/entity-mapper.service";
import { EntityDatatype } from "../../basic-datatypes/entity/entity.datatype";
import { DateWithAgeDatatype } from "../../basic-datatypes/date-with-age/date-with-age.datatype";
import { DateWithAge } from "../../basic-datatypes/date-with-age/dateWithAge";
import { calculateAge } from "../../../utils/utils";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { GeoLocation } from "app/features/location/geo-location";
import { ConfigurableEnumValue } from "app/core/basic-datatypes/configurable-enum/configurable-enum.types";
import { Papa } from "ngx-papaparse";
import { parse, unparse } from "papaparse";
import { DefaultDatatype } from "../../entity/default-datatype/default.datatype";
import { EntityActionsService } from "../../entity/entity-actions/entity-actions.service";
import { AttendanceDatatype } from "../../../features/attendance/model/attendance.datatype";
import { SchemaEmbedDatatype } from "../../basic-datatypes/schema-embed/schema-embed.datatype";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";
import { UpdateMetadata } from "../../entity/model/update-metadata";
import { UpdateMetadataDatatype } from "../../entity/model/update-metadata.datatype";

describe("DownloadService", () => {
  let service: DownloadService;
  let mockDataTransformationService: any;
  let mockedEntityMapper: any;
  const testSchool = TestEntity.create({ name: "Test School" });
  const testChild = TestEntity.create("Test Child");

  beforeEach(() => {
    mockDataTransformationService = {
      queryAndTransformData: vi.fn(),
    };
    mockedEntityMapper = {
      load: vi.fn(),
    };
    mockedEntityMapper.load.mockImplementation(async (entityType, id) => {
      switch (id) {
        case testChild.getId():
          return testChild as any;
        case testSchool.getId():
          return testSchool as any;
        default:
          throw databaseError({ message: "missing", status: 404 });
      }
    });

    TestBed.configureTestingModule({
      providers: [
        DownloadService,
        {
          provide: DataTransformationService,
          useValue: mockDataTransformationService,
        },
        { provide: EntityMapperService, useValue: mockedEntityMapper },
        {
          provide: EntityActionsService,
          useValue: { anonymize: vi.fn() },
        },
        { provide: EntityRegistry, useValue: new EntityRegistry() },
        {
          provide: DefaultDatatype,
          useClass: EntityDatatype,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: AttendanceDatatype,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: SchemaEmbedDatatype,
          multi: true,
        },
        { provide: DefaultDatatype, useClass: DateDatatype, multi: true },
        {
          provide: DefaultDatatype,
          useClass: UpdateMetadataDatatype,
          multi: true,
        },
        {
          provide: DefaultDatatype,
          useClass: DateWithAgeDatatype,
          multi: true,
        },
        {
          provide: Papa,
          useValue: {
            unparse: (...args: Parameters<typeof unparse>) => unparse(...args),
            parse: (...args: Parameters<typeof parse>) => parse(...args),
          },
        },
      ],
    });
    service = TestBed.inject(DownloadService);
  });

  it("opens download link when pressing button", async () => {
    const link = document.createElement("a");
    const clickSpy = vi.spyOn(link, "click");
    // Needed to later reset the createElement function, otherwise subsequent calls result in an error
    const oldCreateElement = document.createElement;
    document.createElement = vi.fn().mockReturnValue(link);

    expect(clickSpy).not.toHaveBeenCalled();
    await service.triggerDownload([], "json", "someFileName");
    expect(clickSpy).toHaveBeenCalled();
    // reset createElement otherwise results in: 'an Error was thrown after all'
    document.createElement = oldCreateElement;
  });

  describe("triggerFileDownload", () => {
    let link: HTMLAnchorElement;
    let createObjectUrlSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      link = document.createElement("a");
      vi.spyOn(link, "click").mockImplementation(() => {});
      vi.spyOn(document, "createElement").mockReturnValue(link);
      createObjectUrlSpy = vi.spyOn(globalThis.URL, "createObjectURL");
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("downloads a ready-made file unchanged", () => {
      service.triggerFileDownload(
        new Uint8Array([80, 75, 3, 4]).buffer,
        "letter.docx",
        "docx",
      );

      expect(link.download).toBe("letter.docx");
      expect((createObjectUrlSpy.mock.calls[0][0] as Blob).size).toBe(4);
      expect(link.click).toHaveBeenCalled();
    });

    it.each([
      ["letter", "docx", "letter.docx"],
      ["letter.DOCX", "docx", "letter.DOCX"],
      ["report.pdf", "zip", "report.pdf.zip"],
    ])("names %s of type %s as %s", (filename, extension, expectedFilename) => {
      service.triggerFileDownload(new ArrayBuffer(1), filename, extension);

      expect(link.download).toBe(expectedFilename);
    });
  });

  it("should contain a column for every property", async () => {
    const docs = [
      { _id: "Test:1", test: 1 },
      { _id: "Test:2", other: 2 },
    ];

    const csvExport = await service.createCsv(docs);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(2 + 1); // includes 1 header line
    expect(rows[0].split(DownloadService.SEPARATOR_COL)).toHaveLength(3);
  });

  it("should create a csv string correctly", async () => {
    const mockRows = [
      ["col1", "col2"],
      ["val1", "val2"],
    ];
    vi.spyOn(service, "prepareExportData").mockResolvedValue(mockRows);

    const result = await service.createCsv([]);

    expect(result).toBe(
      '"col1","col2"' + DownloadService.SEPARATOR_ROW + '"val1","val2"',
    );
  });

  it("should transform object values to their label for export when available (e.g. configurable-enum)", async () => {
    const testEnumValue: ConfigurableEnumValue = {
      id: "ID VALUE",
      label: "label value",
    };
    const testDate = "2020-01-30";

    @DatabaseEntity("ValuesDownloadTestEntity")
    class ValuesDownloadTestEntity extends Entity {
      @DatabaseField({ label: "test enum" })
      enumProperty: ConfigurableEnumValue;
      @DatabaseField({ label: "test date" })
      dateProperty: Date;
      @DatabaseField({ label: "test boolean" })
      boolProperty: boolean;
    }

    const testEntity = new ValuesDownloadTestEntity();
    testEntity.enumProperty = testEnumValue;
    testEntity.dateProperty = moment(testDate).toDate();
    testEntity.boolProperty = true;

    const csvExport = await service.createCsv([testEntity]);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(1 + 1); // includes 1 header line
    const columnValues = rows[1].split(DownloadService.SEPARATOR_COL);
    expect(columnValues).toHaveLength(3); // Properties (_id is filter out by default)
    expect(columnValues).toContain('"' + testEnumValue.label + '"');
    expect(columnValues).toContain('"' + testDate + '"');
    expect(columnValues).toContain('"true"');
  });

  it("should add columns with entity toString for referenced entities in export", async () => {
    class EntityRefDownloadTestEntity extends Entity {
      @DatabaseField({ dataType: "entity", label: "referenced entity" })
      relatedEntity: string;
      @DatabaseField({ dataType: "entity", label: "referenced entity 2" })
      relatedEntity2: string;
    }

    const relatedEntity = testSchool;
    const relatedEntity2 = testChild;

    const testEntity = new EntityRefDownloadTestEntity();
    testEntity.relatedEntity = relatedEntity.getId();
    testEntity.relatedEntity2 = relatedEntity2.getId();

    const csvExport = await service.createCsv([testEntity]);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(1 + 1); // includes 1 header line
    const columnValues = rows[1].split(DownloadService.SEPARATOR_COL);
    expect(columnValues).toHaveLength(4);
    expect(columnValues).toContain('"' + relatedEntity.getId() + '"');
    expect(columnValues).toContain('"' + relatedEntity.toString() + '"');
    expect(columnValues).toContain('"' + relatedEntity2.getId() + '"');
    expect(columnValues).toContain('"' + relatedEntity2.toString() + '"');
  });

  it("should add column with entity toString for referenced array of entities in export", async () => {
    class EntityRefDownloadTestEntity extends Entity {
      @DatabaseField({
        dataType: EntityDatatype.dataType,
        isArray: true,
        label: "referenced entities",
      })
      relatedEntitiesArray: string[];
    }

    const testEntity = new EntityRefDownloadTestEntity();
    testEntity.relatedEntitiesArray = [testSchool.getId(), testChild.getId()];

    const csvExport = await service.createCsv([testEntity]);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(1 + 1); // includes 1 header line
    expect(rows[1]).toBe(
      `"${testSchool.getId()},${testChild.getId()}","${testSchool.toString()},${testChild.toString()}"`,
    );
  });

  it("should handle undefined entity ids without errors", async () => {
    class EntityRefDownloadTestEntity extends Entity {
      @DatabaseField({
        dataType: EntityDatatype.dataType,
        isArray: true,
        label: "referenced entities",
      })
      relatedEntitiesArray: string[];
    }

    const testEntity = new EntityRefDownloadTestEntity();
    testEntity.relatedEntitiesArray = ["undefined-id", testChild.getId()];

    const csvExport = await service.createCsv([testEntity]);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(1 + 1); // includes 1 header line
    expect(rows[1]).toBe(
      `"undefined-id,${testChild.getId()}","<not_found>,${testChild.toString()}"`,
    );
  });

  it("should not resolve (load referenced entities for) columns that are not selected", async () => {
    class SelectedColumnsTestEntity extends Entity {
      @DatabaseField({ label: "Subject" })
      subject: string;

      @DatabaseField({
        dataType: EntityDatatype.dataType,
        label: "referenced entity",
      })
      related: string;
    }
    const entity = new SelectedColumnsTestEntity();
    entity.subject = "Meeting";
    entity.related = testChild.getId();

    const rows = await service.prepareExportData(
      [entity],
      [{ query: ".subject", label: "Subject" }],
    );

    expect(rows).toEqual([["Subject"], ["Meeting"]]);
    expect(mockedEntityMapper.load).not.toHaveBeenCalled();
  });

  it("should limit parallel entity lookups when exporting many rows", async () => {
    class ManyRowsTestEntity extends Entity {
      @DatabaseField({
        dataType: EntityDatatype.dataType,
        label: "referenced entity",
      })
      related: string;
    }
    let running = 0;
    let maxRunning = 0;
    mockedEntityMapper.load.mockImplementation(async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve));
      running--;
      return testChild as any;
    });
    // different ids, so that lookups are not de-duplicated by the cache
    const entities = Array.from({ length: EXPORT_BATCH_SIZE * 3 }, (_, i) => {
      const e = new ManyRowsTestEntity();
      e.related = "TestEntity:" + i;
      return e;
    });

    const rows = await service.prepareExportData(entities);

    expect(rows).toHaveLength(entities.length + 1);
    expect(mockedEntityMapper.load).toHaveBeenCalledTimes(entities.length);
    expect(maxRunning).toBeLessThanOrEqual(EXPORT_BATCH_SIZE);
  });

  it("should fail the export on a transient error instead of writing <not_found>", async () => {
    class FailingLoadTestEntity extends Entity {
      @DatabaseField({
        dataType: EntityDatatype.dataType,
        label: "referenced entity",
      })
      related: string;
    }
    mockedEntityMapper.load.mockRejectedValue(new TypeError("Failed to fetch"));
    const entity = new FailingLoadTestEntity();
    entity.related = testChild.getId();

    await expect(service.createCsv([entity])).rejects.toThrow(
      "Failed to fetch",
    );
  });

  it("exports each entry of an embedded table readably, plus one column per inner field and the number of entries", async () => {
    class AttendanceDownloadTestEntity extends Entity {
      @DatabaseField({
        dataType: AttendanceDatatype.dataType,
        isArray: true,
        label: "attendance",
      })
      attendance: any[];
    }

    const testEntity = new AttendanceDownloadTestEntity();
    testEntity.attendance = [
      {
        participant: testSchool.getId(),
        status: { label: "Present" },
        remarks: "",
      },
      {
        participant: testChild.getId(),
        status: { label: "Absent" },
        remarks: "Sick",
      },
    ];

    const csvExport = await service.createCsv([testEntity]);
    const parsed = parse<Record<string, string>>(csvExport, {
      header: true,
      skipEmptyLines: true,
    });

    expect(parsed.errors).toHaveLength(0);
    expect(parsed.data[0]).toEqual({
      attendance: `${testSchool.toString()}, Present; ${testChild.toString()}, Absent, Sick`,
      "attendance (Participant)": `${testSchool.toString()}; ${testChild.toString()}`,
      "attendance (Status)": "Present; Absent",
      // an empty value keeps its position, so that values of one entry line up across the columns
      "attendance (Remarks)": "; Sick",
      "attendance (number of entries)": "2",
    });
  });

  it("keeps the number of entries of an embedded table apart from an inner field with the id 'count'", async () => {
    class EmbeddedCountDownloadTestEntity extends Entity {
      @DatabaseField({
        dataType: SchemaEmbedDatatype.dataType,
        isArray: true,
        label: "items",
        additional: { count: { dataType: "number", label: "Count" } },
      })
      items: any[];
    }

    const testEntity = new EmbeddedCountDownloadTestEntity();
    testEntity.items = [{ count: 5 }, { count: 7 }];

    const csvExport = await service.createCsv([testEntity]);
    const parsed = parse<Record<string, string>>(csvExport, {
      header: true,
      skipEmptyLines: true,
    });

    expect(parsed.data[0]).toEqual({
      items: "5; 7",
      "items (Count)": "5; 7",
      "items (number of entries)": "2",
    });
  });

  it("exports a single embedded object with one column per inner field", async () => {
    class EmbeddedObjectDownloadTestEntity extends Entity {
      @DatabaseField({
        dataType: SchemaEmbedDatatype.dataType,
        label: "contact",
        additional: {
          person: { dataType: EntityDatatype.dataType, label: "Person" },
          since: { label: "Since" },
        },
      })
      contact: any;
    }

    const testEntity = new EmbeddedObjectDownloadTestEntity();
    testEntity.contact = {
      person: testChild.getId(),
      since: moment("2020-01-15").toDate(),
    };

    const csvExport = await service.createCsv([testEntity]);
    const parsed = parse<Record<string, string>>(csvExport, {
      header: true,
      skipEmptyLines: true,
    });

    expect(parsed.data[0]).toEqual({
      "contact (Person)": testChild.toString(),
      "contact (Since)": "2020-01-15",
    });
  });

  it("should stringify object values when csv output would otherwise be [object Object]", async () => {
    @DatabaseEntity("ObjectFieldDownloadTestEntity")
    class ObjectFieldDownloadTestEntity extends Entity {
      @DatabaseField({ label: "details" })
      details: any;
    }

    const testEntity = new ObjectFieldDownloadTestEntity();
    testEntity.details = { a: 1, nested: { b: "x" } };

    const csvExport = await service.createCsv([testEntity]);
    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);

    expect(rows).toHaveLength(1 + 1); // includes 1 header line
    expect(rows[1]).not.toContain("[object Object]");
    expect(rows[1]).toContain('""a"":1');
    expect(rows[1]).toContain('""nested"":{');
  });

  it("should export when and by whom a record was updated only if these columns are selected", async () => {
    const testEntity = new TestEntity();
    testEntity.updated = new UpdateMetadata(
      "user-1",
      new Date(2026, 10, 26, 10, 30),
    );

    const selectedCsv = await service.createCsv(
      [testEntity],
      [{ query: "updated_at" }, { query: "updated_by" }],
    );
    const defaultCsv = await service.createCsv([testEntity]);

    expect(selectedCsv).toContain("2026-11-26");
    expect(selectedCsv).toContain("user-1");
    expect(defaultCsv).not.toContain("user-1");
  });

  it("should export all properties using object keys as headers, if no schema is available", async () => {
    const docs = [
      { _id: "Test:1", name: "Child 1" },
      { _id: "Test:2", name: "Child 2" },
    ];

    const csvExport = await service.createCsv(docs);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(2 + 1); // includes 1 header line
    const columnHeaders = rows[0].split(DownloadService.SEPARATOR_COL);
    const columnValues = rows[1].split(DownloadService.SEPARATOR_COL);

    expect(columnValues).toHaveLength(2);
    expect(columnHeaders).toHaveLength(2);
    expect(columnHeaders).toContain('"_id"');
  });

  it("should stringify object values for plain-row csv exports without schema", async () => {
    const docs = [
      { _id: "Test:1", details: { a: 1, nested: { b: "x" } } },
      { _id: "Test:2", details: { a: 2 } },
    ];

    const csvExport = await service.createCsv(docs);

    expect(csvExport).not.toContain("[object Object]");
    expect(csvExport).toContain('""a"":1');
    expect(csvExport).toContain('""nested"":{');
  });

  it("should only export columns that have labels defined in entity schema and use the schema labels as export headers", async () => {
    const testString: string = "Test 1";

    @DatabaseEntity("LabelDownloadTestEntity")
    class LabelDownloadTestEntity extends Entity {
      @DatabaseField({ label: "test string" })
      stringProperty: string;
      @DatabaseField({ label: "test date" })
      otherProperty: string;
      @DatabaseField()
      boolProperty: boolean;
    }

    const labelTestEntity = new LabelDownloadTestEntity();
    labelTestEntity.stringProperty = testString;
    labelTestEntity.otherProperty = "x";
    labelTestEntity.boolProperty = true;

    const incompleteTestEntity = new LabelDownloadTestEntity();
    incompleteTestEntity.otherProperty = "second row";

    const csvExport = await service.createCsv([
      labelTestEntity,
      incompleteTestEntity,
    ]);

    const rows = csvExport.split(DownloadService.SEPARATOR_ROW);
    expect(rows).toHaveLength(1 + 2); // includes 1 header line

    const columnHeaders = rows[0].split(DownloadService.SEPARATOR_COL);
    expect(columnHeaders).toHaveLength(2);
    expect(columnHeaders).toContain('"test string"');
    expect(columnHeaders).toContain('"test date"');

    const entity2Values = rows.find((r) => r.includes("second row"));
    expect(entity2Values).toEqual(',"second row"'); // first column empty!
  });

  it("should export a date as YYYY-MM-dd only", async () => {
    const dateString = "2021-01-01";
    const dateObject = moment(dateString).toDate();
    dateObject.setHours(10, 11, 12);

    const exportData = [
      {
        date: dateObject,
        number: 10,
        string: "someString",
      },
    ];

    const csv = await service.createCsv(exportData);

    const results = csv.split(DownloadService.SEPARATOR_ROW);
    expect(results).toEqual([
      '"date","number","string"',
      `"${dateString}","10","someString"`,
    ]);
  });

  it("should prepare export rows with headers and data for plain objects", async () => {
    const data = [
      { name: "Alice", age: 30 },
      { name: "Bob", age: 25 },
    ];

    const rows = await service.prepareExportData(data);

    expect(rows[0]).toEqual(["name", "age"]);
    expect(rows[1]).toEqual(["Alice", 30]);
    expect(rows[2]).toEqual(["Bob", 25]);
  });

  it("should prepare export rows with schema labels for entity data", async () => {
    @DatabaseEntity("XlsxLabelTestEntity")
    class XlsxLabelTestEntity extends Entity {
      @DatabaseField({ label: "Full Name" })
      fullName: string;
      @DatabaseField({ label: "Score" })
      score: number;
    }

    const entity = new XlsxLabelTestEntity();
    entity.fullName = "Test Person";
    entity.score = 42;

    const rows = await service.prepareExportData([entity]);

    expect(rows[0]).toContain("Full Name");
    expect(rows[0]).toContain("Score");
    expect(rows[1]).toContain("Test Person");
    expect(rows[1]).toContain(42);
  });

  it("should add readable columns for referenced entities in export rows", async () => {
    class XlsxEntityRefTestEntity extends Entity {
      @DatabaseField({ dataType: EntityDatatype.dataType, label: "School" })
      relatedEntity: string;
    }

    const testEntity = new XlsxEntityRefTestEntity();
    testEntity.relatedEntity = testSchool.getId();

    const rows = await service.prepareExportData([testEntity]);

    expect(rows[0]).toContain("School");
    expect(rows[0]).toContain("School (readable)");
    expect(rows[1]).toContain(testSchool.getId());
    expect(rows[1]).toContain(testSchool.toString());
  });

  it("should export a non-empty age column for date-with-age fields", async () => {
    @DatabaseEntity("AgeExportTestEntity")
    class AgeExportTestEntity extends Entity {
      @DatabaseField({ label: "Date of birth", dataType: "date-with-age" })
      dateOfBirth: Date;
    }

    const entity = new AgeExportTestEntity();
    entity.dateOfBirth = new DateWithAge(moment("2000-01-01").toDate());

    const rows = await service.prepareExportData(
      [entity],
      [{ query: ".dateOfBirth_age" }],
    );

    expect(rows[0]).toEqual(["Date of birth (age)"]);
    expect(rows[1]).toEqual([calculateAge(entity.dateOfBirth as DateWithAge)]);
  });

  it("should use the provided column label as the export header", async () => {
    @DatabaseEntity("LabelOverrideTestEntity")
    class LabelOverrideTestEntity extends Entity {
      @DatabaseField({ label: "Date of birth", dataType: "date-with-age" })
      dateOfBirth: Date;
    }

    const entity = new LabelOverrideTestEntity();
    entity.dateOfBirth = new DateWithAge(moment("2000-01-01").toDate());

    const rows = await service.prepareExportData(
      [entity],
      [{ query: ".dateOfBirth_age", label: "Age" }],
    );

    expect(rows[0]).toEqual(["Age"]);
    expect(rows[1]).toEqual([calculateAge(entity.dateOfBirth as DateWithAge)]);
  });

  it("should restrict entity export to the selected columns only", async () => {
    @DatabaseEntity("SelectedColumnsTestEntity")
    class SelectedColumnsTestEntity extends Entity {
      @DatabaseField({ label: "Full Name" })
      fullName: string;
      @DatabaseField({ label: "Score" })
      score: number;
    }

    const entity = new SelectedColumnsTestEntity();
    entity.fullName = "Test Person";
    entity.score = 42;

    const rows = await service.prepareExportData(
      [entity],
      [{ query: ".fullName" }],
    );

    expect(rows[0]).toEqual(["Full Name"]);
    expect(rows[1]).toEqual(["Test Person"]);
  });

  it("should restrict plain-object export to the selected columns only", async () => {
    const data = [{ name: "Alice", age: 30 }];

    const rows = await service.prepareExportData(data, [{ query: ".name" }]);

    expect(rows[0]).toEqual(["name"]);
    expect(rows[1]).toEqual(["Alice"]);
  });

  it("should export a selected column that is not a schema field from the raw entity value", async () => {
    @DatabaseEntity("RuntimeFieldTestEntity")
    class RuntimeFieldTestEntity extends Entity {
      @DatabaseField({ label: "Name" })
      name: string;
    }

    const entity = new RuntimeFieldTestEntity();
    entity.name = "Test Person";
    // runtime-attached property that is not part of the schema
    (entity as any).schoolId = "School:1";

    const rows = await service.prepareExportData(
      [entity],
      [{ query: ".schoolId", label: "School" }],
    );

    expect(rows[0]).toEqual(["School"]);
    expect(rows[1]).toEqual(["School:1"]);
  });

  it("should return empty rows array for empty data in export", async () => {
    const rows = await service.prepareExportData([]);

    expect(rows).toHaveLength(1); // one empty header row
    expect(rows[0]).toHaveLength(0);
  });

  it("should export a location as its locationString only", async () => {
    const locationObject: GeoLocation = {
      locationString: "Test Location",
      geoLookup: { lat: 0, lon: 0, display_name: "lookup location" },
    };

    const exportData = [
      {
        address: locationObject,
      },
    ];

    const csv = await service.createCsv(exportData);

    const results = csv.split(DownloadService.SEPARATOR_ROW);
    expect(results).toEqual([
      '"address"',
      `"${locationObject.locationString}"`,
    ]);
  });

  // Regression test for #4083: hierarchical (v2) SQL reports produce a
  // pre-formatted raw CSV string as export data. The xlsx path used to reject
  // any non-array input and return an empty Blob, producing a corrupt .xlsx
  // file that Excel 365 could not open.
  // mirrors the indented output of SqlReportService.getCsvforV2 (incl. its
  // trailing row separator, which papa's skipEmptyLines must drop)
  const hierarchicalReportCsv =
    ["Name,,Value", '"Group A",,"5"', ',"Child A1","3"'].join(
      DownloadService.SEPARATOR_ROW,
    ) + DownloadService.SEPARATOR_ROW;

  it("should build a valid xlsx workbook from a raw CSV string instead of an empty blob", async () => {
    const blob = await service["getFormattedBlobData"](
      hierarchicalReportCsv,
      "xlsx",
    );

    // a real (non-empty) xlsx file, not the previous empty `Blob([""])`
    expect(blob.size).toBeGreaterThan(0);
    expect(blob.type).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    // xlsx is a ZIP container and must start with the "PK\x03\x04" signature
    const signature = new Uint8Array(await blob.arrayBuffer()).subarray(0, 4);
    expect(Array.from(signature)).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it("should convert a raw CSV string into worksheet rows for xlsx export", async () => {
    const buildXlsxSpy = vi
      .spyOn(service as any, "buildXlsxBlob")
      .mockResolvedValue(new Blob([""]));

    await service.createXlsx(hierarchicalReportCsv);

    // CSV is parsed into row arrays (incl. preserved indentation columns),
    // and the trailing empty line is dropped

    expect(buildXlsxSpy).toHaveBeenCalledWith([
      ["Name", "", "Value"],
      ["Group A", "", "5"],
      ["", "Child A1", "3"],
    ]);
  });
});
