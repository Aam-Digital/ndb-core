import { TestBed } from "@angular/core/testing";
import { PaginatedDataSource } from "./paginated-data-source";
import { MockedTestingModule } from "#src/app/utils/mocked-testing.module";
import { Entity } from "#src/app/core/entity/model/entity";
import { TestEntity } from "#src/app/utils/test-utils/TestEntity";
import { deferred } from "#src/app/utils/test-utils/deferred";
import {
  EntityMapperService,
  FULL_LOAD_PAGE_SIZE,
} from "#src/app/core/entity/entity-mapper/entity-mapper.service";
import { Subject } from "rxjs";
import { MatPaginator, PageEvent } from "@angular/material/paginator";
import { MatSnackBar } from "@angular/material/snack-bar";
import { MatSort } from "@angular/material/sort";
import { DatabaseEntity } from "#src/app/core/entity/database-entity.decorator";
import {
  createEmptyValueFilter,
  DataFilter,
} from "#src/app/core/filter/filters/filters";
import { MemoryPouchDatabase } from "#src/app/core/database/pouchdb/memory-pouch-database";
import { SyncStateSubject } from "#src/app/core/session/session-type";
import { FilterGeneratorService } from "#src/app/core/filter/filter-generator/filter-generator.service";
import { FilterService } from "#src/app/core/filter/filter.service";
import { EntitySchemaService } from "#src/app/core/entity/schema/entity-schema.service";
import moment from "moment";

/**
 * A minimal fake MatPaginator: PaginatedDataSource only reads `pageSize`/
 * `pageIndex` and reacts to `.initialized`/`.page` emissions, and (indirectly,
 * via the base class's `dataFilter` effect) calls `.firstPage()`.
 */
function createFakePaginator(pageSize: number, pageIndex = 0) {
  return {
    pageSize,
    pageIndex,
    initialized: new Subject<void>(),
    page: new Subject<PageEvent>(),
    firstPage: () => {},
  };
}

/**
 * Simulate a user-driven page/size change: a real MatPaginator updates its own
 * `pageIndex`/`pageSize` properties *before* emitting the `page` event, and
 * PaginatedDataSource's subscriber reads those live properties off the
 * paginator (not the event payload) - so the fake must mirror that.
 */
function firePage(
  paginator: ReturnType<typeof createFakePaginator>,
  event: PageEvent,
) {
  paginator.pageIndex = event.pageIndex;
  paginator.pageSize = event.pageSize;
  paginator.page.next(event);
}

async function flush() {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe("PaginatedDataSource", () => {
  let dataSource: PaginatedDataSource<Entity>;
  let findTypeSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MockedTestingModule.withState()],
    });
    findTypeSpy = vi.spyOn(TestBed.inject(EntityMapperService), "findType");
    dataSource = TestBed.runInInjectionContext(
      () => new PaginatedDataSource<Entity>(),
    );
  });

  describe("processFilterForDB", () => {
    function processFilter(filter: object) {
      return (dataSource as any).processFilterForDB(filter);
    }

    it("should leave filters without 'isActive' unchanged", () => {
      expect(processFilter({ name: "x", $or: [{ a: 1 }] })).toEqual({
        name: "x",
        $or: [{ a: 1 }],
      });
    });

    it("should strip the '.id' suffix of entity/enum reference keys (stored by id only)", () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });

      expect(processFilter({ "category.id": "SCHOOL" })).toEqual({
        category: "SCHOOL",
      });
    });

    it("should keep '.id' where it is a real path into an object value", () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });

      // `other` is a plain field, so its value is an object of its own and
      // rewriting this would silently match nothing
      expect(processFilter({ "other.id": "x" })).toEqual({ "other.id": "x" });
    });

    it("should strip the '.id' suffix also within nested $or / $elemMatch conditions of enum filters", () => {
      // the rewrite consults the field's datatype, so the type has to be known
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });

      expect(
        processFilter({
          $or: [
            { "category.id": "SCHOOL" },
            { "category.id": { $elemMatch: { $eq: "SCHOOL" } } },
          ],
        }),
      ).toEqual({
        $or: [
          { category: "SCHOOL" },
          { category: { $elemMatch: { $eq: "SCHOOL" } } },
        ],
      });
    });

    it("should keep the language segment of a multi-lingual field's path", () => {
      @DatabaseEntity("PaginatedTranslatableTest")
      class TranslatableTest extends Entity {}
      TranslatableTest.schema.set("title", { dataType: "translatable-text" });
      dataSource.loadRecordConfig.set({ entityCtr: TranslatableTest });

      // the language is a path into the stored translation map, not a field of its own
      expect(
        processFilter({ "title.en-US": { $regex: "report", $options: "i" } }),
      ).toEqual({ "title.en-US": { $regex: "(?i)report" } });
    });

    describe("on fields nested inside embedded fields", () => {
      @DatabaseEntity("PaginatedEmbedTest")
      class EmbedTest extends Entity {}
      EmbedTest.schema.set("category", {
        dataType: "configurable-enum",
        additional: "categories",
      });
      EmbedTest.schema.set("attendance", {
        dataType: "attendance",
        isArray: true,
      });
      EmbedTest.schema.set("childrenAttendance", {
        dataType: "event-attendance-map",
      });
      EmbedTest.schema.set("phone", {
        dataType: "schema-embed",
        additional: {
          type: { dataType: "configurable-enum", additional: "phone-types" },
        },
      });
      EmbedTest.schema.set("log", {
        dataType: "schema-embed",
        isArray: true,
        additional: {
          tags: {
            dataType: "configurable-enum",
            isArray: true,
            additional: "tags",
          },
          period: { dataType: "date-range" },
        },
      });

      // documents as stored in the database, not as loaded entities
      const docs = [
        {
          _id: "PaginatedEmbedTest:a",
          category: "SCHOOL",
          attendance: [{ participant: "Child:a", status: "PRESENT" }],
          childrenAttendance: [["Child:a", { status: "PRESENT" }]],
          phone: { type: "mobile" },
          log: [
            {
              tags: ["A", "B"],
              period: { start: "2026-03-12", end: "2026-03-18" },
            },
          ],
        },
        {
          _id: "PaginatedEmbedTest:b",
          attendance: [{ participant: "Child:b" }],
          childrenAttendance: [["Child:b", { remarks: "" }]],
          phone: { type: "landline" },
          log: [
            {
              tags: ["C"],
              period: { start: "2026-01-01", end: "2026-02-01" },
            },
            { tags: [], period: { start: "2026-05-01" } },
          ],
        },
      ];

      /** the "not defined" filter as FilterGeneratorService builds it for an embedded array */
      function notDefinedInArray(
        outerProp: string,
        innerProp: string,
        innerIsArray = false,
      ) {
        const inner = createEmptyValueFilter(innerProp, true, innerIsArray) as {
          $or: object[];
        };
        return {
          $or: [
            { [outerProp]: { $exists: false } },
            { [outerProp]: { $size: 0 } },
            ...inner.$or.map((c) => ({ [outerProp]: { $elemMatch: c } })),
          ],
        };
      }

      let database: MemoryPouchDatabase;

      beforeEach(async () => {
        database = new MemoryPouchDatabase(
          "paginated-embed-test",
          new SyncStateSubject(),
        );
        database.init();
        await database.putAll(docs);
        dataSource.loadRecordConfig.set({ entityCtr: EmbedTest });
      });

      afterEach(() => database.destroy());

      it.each([
        [
          "top-level enum not defined",
          createEmptyValueFilter("category", true),
          ["b"],
        ],
        [
          "enum in embedded array",
          { attendance: { $elemMatch: { "status.id": "PRESENT" } } },
          ["a"],
        ],
        [
          "entity in embedded array",
          { attendance: { $elemMatch: { participant: "Child:b" } } },
          ["b"],
        ],
        [
          "enum not defined in embedded array",
          notDefinedInArray("attendance", "status"),
          ["b"],
        ],
        [
          "participant in legacy attendance tuple",
          { childrenAttendance: { $elemMatch: { participant: "Child:a" } } },
          ["a"],
        ],
        [
          "enum in legacy attendance tuple",
          { childrenAttendance: { $elemMatch: { "status.id": "PRESENT" } } },
          ["a"],
        ],
        [
          "enum not defined in legacy attendance tuple",
          notDefinedInArray("childrenAttendance", "status"),
          ["b"],
        ],
        [
          "multi-value enum in embedded array",
          {
            log: {
              $elemMatch: { "tags.id": { $elemMatch: { $eq: "B" } } },
            },
          },
          ["a"],
        ],
        [
          "multi-value enum not defined in embedded array",
          notDefinedInArray("log", "tags", true),
          ["b"],
        ],
        [
          "enum in single embedded object",
          { "phone.type.id": "mobile" },
          ["a"],
        ],
      ])(
        "matches the stored documents for: %s",
        async (_, filter, expected) => {
          const result = await database.find(
            "PaginatedEmbedTest",
            processFilter(filter),
          );

          expect(result.docs.map((d) => d._id)).toEqual(
            expected.map((id) => `PaginatedEmbedTest:${id}`),
          );
        },
      );

      it("matches only the stored documents with an entry whose period overlaps the dates, for a period in an embedded array", async () => {
        // "b" has a period before and another one after the dates, but none overlapping them
        const dateFilter = (
          await TestBed.inject(FilterGeneratorService).generate(
            [{ id: "log.period" }],
            EmbedTest,
            [],
          )
        )[0];
        dateFilter.selectedOptionValues = ["2026-03-10", "2026-03-20"];

        const result = await database.find(
          "PaginatedEmbedTest",
          processFilter(dateFilter.getFilter()),
        );

        expect(result.docs.map((d) => d._id)).toEqual(["PaginatedEmbedTest:a"]);
      });
    });
  });

  describe("date filters on fields not stored as a day", () => {
    @DatabaseEntity("PaginatedDateTest")
    class DateTest extends Entity {}
    DateTest.schema.set("time", { dataType: "date" });
    DateTest.schema.set("month", { dataType: "month" });
    DateTest.schema.set("log", {
      dataType: "schema-embed",
      isArray: true,
      additional: { time: { dataType: "date" } },
    });
    DateTest.schema.set("meta", {
      dataType: "schema-embed",
      additional: { time: { dataType: "date" } },
    });

    /** a local date and time as stored in the database for a "date" field: a UTC timestamp */
    const timestamp = (localTime: string) => moment(localTime).toISOString();

    // documents as stored in the database, not as loaded entities
    const docs = [
      ["a", "2026-03-11T23:30", "2026-02"],
      ["b", "2026-03-12T00:00", "2026-03"],
      ["c", "2026-03-12T23:30", "2026-04"],
      ["d", "2026-03-13T00:00", "2026-05"],
    ].map(([id, time, month], i) => ({
      _id: `PaginatedDateTest:${id}`,
      time: timestamp(time),
      month,
      log: [{ time: timestamp(time) }],
      meta: { time: timestamp(time) },
      // the database compares objects key by key, so their order matters
      updated:
        i % 2 === 0
          ? { by: "User:1", at: timestamp(time) }
          : { at: timestamp(time), by: "User:1" },
    }));

    let database: MemoryPouchDatabase;

    beforeEach(async () => {
      database = new MemoryPouchDatabase(
        "paginated-date-test",
        new SyncStateSubject(),
      );
      database.init();
      await database.putAll(docs);
      dataSource.loadRecordConfig.set({ entityCtr: DateTest });
      findTypeSpy.mockImplementation(async (_, selector, __, sort) => ({
        records: (
          await database.find("PaginatedDateTest", selector, undefined, sort)
        ).docs.map(loadEntity),
        bookmark: undefined,
      }));
    });

    afterEach(() => database.destroy());

    function loadEntity(doc: object) {
      return TestBed.inject(EntitySchemaService).loadDataIntoEntity(
        new DateTest(),
        doc,
      );
    }

    /** the ids of the records matching the filter, as loaded by the list from the database and as filtered in memory */
    async function matchingIds(filter: object) {
      dataSource.dataFilter.set(filter as DataFilter<Entity>);
      TestBed.tick();
      const loaded = await dataSource.getAllData(true);

      const inMemory = (await database.getAll("PaginatedDateTest:"))
        .map(loadEntity)
        .filter(
          TestBed.inject(FilterService).getFilterPredicate(
            filter as DataFilter<Entity>,
          ),
        );

      return {
        loaded: loaded.map((e) => e.getId()),
        inMemory: inMemory.map((e) => e.getId()),
      };
    }

    function dateTestIds(ids: string[]) {
      return ids.map((id) => `PaginatedDateTest:${id}`);
    }

    it.each([
      ["time", "2026-03-12", "2026-03-12", ["b", "c"]],
      ["log.time", "2026-03-12", "2026-03-12", ["b", "c"]],
      ["meta.time", "2026-03-12", "2026-03-12", ["b", "c"]],
      ["month", "2026-03-01", "2026-03-31", ["b"]],
      // a month counts as its first day
      ["month", "2026-03-15", "2026-04-15", ["c"]],
    ])(
      "loads the same records as filtering in memory for a date filter on %s from %s to %s",
      async (field, from, to, expected) => {
        const dateFilter = (
          await TestBed.inject(FilterGeneratorService).generate(
            [{ id: field }],
            DateTest,
            [],
          )
        )[0];
        dateFilter.selectedOptionValues = [from, to];

        expect(await matchingIds(dateFilter.getFilter())).toEqual({
          loaded: dateTestIds(expected),
          inMemory: dateTestIds(expected),
        });
      },
    );

    it.each<["asc" | "desc", string[]]>([
      ["asc", ["a", "b", "c", "d"]],
      ["desc", ["d", "c", "b", "a"]],
    ])(
      "sorts %s by the date inside the created / updated metadata",
      async (dir, expected) => {
        const sort = TestBed.runInInjectionContext(() => new MatSort());
        sort.active = "updated";
        sort.direction = dir;
        dataSource.sort = sort;

        const sorted = await dataSource.getAllData();

        expect(sorted.map((e) => e.getId())).toEqual(dateTestIds(expected));
      },
    );

    it.each([
      [{ time: { $gt: "2026-03-11", $lt: "2026-03-13" } }, ["b", "c"]],
      [{ month: { $gt: "2026-03-01", $lt: "2026-05-01" } }, ["c"]],
      [{ month: { $gt: "2026-03-15", $lt: "2026-05-15" } }, ["c", "d"]],
    ])(
      "loads the same records as filtering in memory for the exclusive bounds %j",
      async (filter, expected) => {
        expect(await matchingIds(filter)).toEqual({
          loaded: dateTestIds(expected),
          inMemory: dateTestIds(expected),
        });
      },
    );

    it.each([
      { time: { $gte: "2026-03-14", $lte: "2026-03-14" } },
      { time: { $lt: "2026-03-14" } },
    ])(
      "loads the same records as filtering in memory for a date stored without time, for %j",
      async (filter) => {
        await database.put({ _id: "PaginatedDateTest:e", time: "2026-03-14" });

        const { loaded, inMemory } = await matchingIds(filter);

        expect(loaded).toEqual(inMemory);
      },
    );
  });

  describe("getAllData", () => {
    it("should return [] when no entity type is configured", async () => {
      expect(await dataSource.getAllData()).toEqual([]);
    });

    it("should page through the DB to return ALL records, not just CouchDB's default page", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });

      // a completely filled page implies there may be more -> another request;
      // a partially filled page means the end is reached
      const firstPage = Array.from(
        { length: FULL_LOAD_PAGE_SIZE },
        (_, i) => new TestEntity(`${i}`),
      );
      const lastPage = [new TestEntity("last-1"), new TestEntity("last-2")];
      findTypeSpy
        .mockResolvedValueOnce({ records: firstPage, bookmark: "bm1" })
        .mockResolvedValueOnce({ records: lastPage, bookmark: "bm2" });

      const result = await dataSource.getAllData(false);

      expect(result).toEqual([...firstPage, ...lastPage]);
      expect(findTypeSpy).toHaveBeenCalledTimes(2);
      // each request explicitly asks for a page (so CouchDB does not cap at 25)
      expect(findTypeSpy).toHaveBeenNthCalledWith(
        1,
        TestEntity,
        {},
        { limit: FULL_LOAD_PAGE_SIZE, bookmark: undefined },
        {},
      );
      // the second request continues from the bookmark of the first, not a skip offset
      expect(findTypeSpy).toHaveBeenNthCalledWith(
        2,
        TestEntity,
        {},
        { limit: FULL_LOAD_PAGE_SIZE, bookmark: "bm1" },
        {},
      );
    });

    it("should stop after a single request when the first page is not full", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      findTypeSpy.mockResolvedValue({
        records: [new TestEntity("1"), new TestEntity("2")],
        bookmark: "bm1",
      });

      const result = await dataSource.getAllData(false);

      expect(result).toHaveLength(2);
      expect(findTypeSpy).toHaveBeenCalledOnce();
    });

    it("should apply the current (processed) filter when requested filtered", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      dataSource.dataFilter.set({ "category.id": "SCHOOL" } as any);
      TestBed.tick(); // compute effectiveFilter from dataFilter
      findTypeSpy.mockClear();
      findTypeSpy.mockResolvedValue({ records: [], bookmark: undefined });

      await dataSource.getAllData(true);

      expect(findTypeSpy).toHaveBeenCalledWith(
        TestEntity,
        { category: "SCHOOL" },
        { limit: FULL_LOAD_PAGE_SIZE, bookmark: undefined },
        {},
      );
    });
  });

  describe("pagination (bookmark-based)", () => {
    it("should request pageSize+1 records with no bookmark for the first page", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      const page0 = Array.from(
        { length: 11 },
        (_, i) => new TestEntity(`${i}`),
      );
      findTypeSpy.mockResolvedValueOnce({
        records: page0,
        bookmark: "bm-page0",
      });

      const paginator = createFakePaginator(10, 0);
      dataSource.paginator = paginator as unknown as MatPaginator;
      paginator.initialized.next();
      await flush();

      expect(findTypeSpy).toHaveBeenCalledWith(
        TestEntity,
        {},
        // the 11th (probe) record is not shown - only pageSize records are
        { limit: 11, bookmark: undefined },
        {},
      );
      expect(dataSource.filteredRecords()).toEqual(page0);
      expect(dataSource.hasUnknownTotalCount()).toBe(true);
    });

    it("should not query anything before a paginator is bound", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      TestBed.tick();
      await flush();

      expect(findTypeSpy).not.toHaveBeenCalled();
      expect(dataSource.filteredRecords()).toEqual([]);
    });

    it("should only fetch the missing records (the deficit) for the next page, continuing from the stored bookmark", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      const page0 = Array.from(
        { length: 11 },
        (_, i) => new TestEntity(`p0-${i}`),
      );
      findTypeSpy.mockResolvedValueOnce({
        records: page0,
        bookmark: "bm-page0",
      });

      const paginator = createFakePaginator(10, 0);
      dataSource.paginator = paginator as unknown as MatPaginator;
      paginator.initialized.next();
      await flush();

      // page index 1 needs records up to index 21 (2 * 10 + 1 probe); 11 are
      // already loaded, so only 10 more should be requested
      const nextBatch = Array.from(
        { length: 10 },
        (_, i) => new TestEntity(`p1-${i}`),
      );
      findTypeSpy.mockResolvedValueOnce({
        records: nextBatch,
        bookmark: "bm-page1",
      });

      firePage(paginator, { pageSize: 10, pageIndex: 1, length: 0 });
      await flush();

      expect(findTypeSpy).toHaveBeenLastCalledWith(
        TestEntity,
        {},
        { limit: 10, bookmark: "bm-page0" },
        {},
      );
      // the array keeps growing - it now holds everything loaded across both pages
      expect(dataSource.filteredRecords()).toEqual([...page0, ...nextBatch]);
    });

    it("should not send another request when navigating back to an already visited page", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      const page0 = Array.from(
        { length: 11 },
        (_, i) => new TestEntity(`p0-${i}`),
      );
      findTypeSpy.mockResolvedValueOnce({
        records: page0,
        bookmark: "bm-page0",
      });

      const paginator = createFakePaginator(10, 0);
      dataSource.paginator = paginator as unknown as MatPaginator;
      paginator.initialized.next();
      await flush();

      const page1Extra = [new TestEntity("p1-0")];
      findTypeSpy.mockResolvedValueOnce({
        records: page1Extra,
        bookmark: "bm-page1",
      });
      firePage(paginator, { pageSize: 10, pageIndex: 1, length: 0 });
      await flush();

      findTypeSpy.mockClear();
      firePage(paginator, { pageSize: 10, pageIndex: 0, length: 0 });
      await flush();

      expect(findTypeSpy).not.toHaveBeenCalled();
      // still the full array loaded so far - navigating backward does not shrink it
      expect(dataSource.filteredRecords()).toEqual([...page0, ...page1Extra]);
    });

    it("should stop requesting once a fetch returns fewer records than asked for (end of data)", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      // only 3 records exist in total, fewer than the requested 11
      const allRecords = [
        new TestEntity("1"),
        new TestEntity("2"),
        new TestEntity("3"),
      ];
      findTypeSpy.mockResolvedValueOnce({
        records: allRecords,
        bookmark: "bm-end",
      });

      const paginator = createFakePaginator(10, 0);
      dataSource.paginator = paginator as unknown as MatPaginator;
      paginator.initialized.next();
      await flush();

      expect(dataSource.filteredRecords()).toEqual(allRecords);
      expect(dataSource.hasUnknownTotalCount()).toBe(false);

      findTypeSpy.mockClear();
      // navigating to a later page must not trigger another request:
      // reachedEnd is already known from the previous, short response
      firePage(paginator, { pageSize: 10, pageIndex: 1, length: 0 });
      await flush();

      expect(findTypeSpy).not.toHaveBeenCalled();
    });

    describe("page size changes", () => {
      it("should not reset the loaded records or bookmark, only fetch the additional deficit", async () => {
        dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
        const page0 = Array.from(
          { length: 11 },
          (_, i) => new TestEntity(`p0-${i}`),
        );
        findTypeSpy.mockResolvedValueOnce({
          records: page0,
          bookmark: "bm-page0",
        });

        const paginator = createFakePaginator(10, 0);
        dataSource.paginator = paginator as unknown as MatPaginator;
        paginator.initialized.next();
        await flush();

        // increasing the page size to 20 needs 21 records in total (20 + 1
        // probe); 11 are already loaded, so only 10 more are requested,
        // continuing from the existing bookmark (not starting over)
        const additional = Array.from(
          { length: 10 },
          (_, i) => new TestEntity(`extra-${i}`),
        );
        findTypeSpy.mockResolvedValueOnce({
          records: additional,
          bookmark: "bm-after-resize",
        });

        firePage(paginator, { pageSize: 20, pageIndex: 0, length: 0 });
        await flush();

        expect(findTypeSpy).toHaveBeenLastCalledWith(
          TestEntity,
          {},
          { limit: 10, bookmark: "bm-page0" },
          {},
        );
        expect(dataSource.filteredRecords()).toEqual([...page0, ...additional]);
      });

      it("should not fetch again when the new (smaller) page size is already fully covered by loaded records", async () => {
        dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
        const page0 = Array.from(
          { length: 11 },
          (_, i) => new TestEntity(`p0-${i}`),
        );
        findTypeSpy.mockResolvedValueOnce({
          records: page0,
          bookmark: "bm-page0",
        });

        const paginator = createFakePaginator(10, 0);
        dataSource.paginator = paginator as unknown as MatPaginator;
        paginator.initialized.next();
        await flush();

        findTypeSpy.mockClear();
        // shrinking the page size still only requires 6 records (5 + 1 probe),
        // already covered by the 11 already loaded
        firePage(paginator, { pageSize: 5, pageIndex: 0, length: 0 });
        await flush();

        expect(findTypeSpy).not.toHaveBeenCalled();
      });
    });

    describe("reset on filter/sort/entity-update", () => {
      async function setUpPageOneWithTwoPages() {
        dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
        const page0 = Array.from(
          { length: 11 },
          (_, i) => new TestEntity(`p0-${i}`),
        );
        findTypeSpy.mockResolvedValueOnce({
          records: page0,
          bookmark: "bm-page0",
        });

        const paginator = createFakePaginator(10, 0);
        dataSource.paginator = paginator as unknown as MatPaginator;
        paginator.initialized.next();
        await flush();

        findTypeSpy.mockResolvedValueOnce({
          records: [new TestEntity("p1-0")],
          bookmark: "bm-page1",
        });
        firePage(paginator, { pageSize: 10, pageIndex: 1, length: 0 });
        await flush();

        findTypeSpy.mockClear();
        return paginator;
      }

      /**
       * Filter, sort and an incoming entity update all invalidate the bookmark chain, so
       * each has to restart paging from page 0. They are one table to keep that shared
       * invariant in one place - only the trigger and the resulting query differ.
       */
      it.each([
        [
          "the filter changes",
          (ds: PaginatedDataSource<Entity>) => {
            ds.dataFilter.set({ name: "test" } as any);
            TestBed.tick();
          },
          { name: "test" },
          {},
        ],
        [
          "the sort order changes",
          (ds: PaginatedDataSource<Entity>) =>
            (ds as any).updateSort("name", "asc"),
          {},
          { prop: "name", dir: "asc" },
        ],
        [
          "an entity update is received",
          (ds: PaginatedDataSource<Entity>) =>
            (ds as any).processEntityUpdate(),
          {},
          {},
        ],
      ])(
        "empties filteredRecords and refetches page 0 when %s",
        async (_trigger, applyTrigger, expectedFilter, expectedSort) => {
          const paginator = await setUpPageOneWithTwoPages();
          const refetchedPage0 = [new TestEntity("refetched-0")];
          findTypeSpy.mockResolvedValueOnce({
            records: refetchedPage0,
            bookmark: "bm-refetched",
          });

          await applyTrigger(dataSource);
          await flush();

          expect(paginator.pageIndex).toBe(0);
          expect(findTypeSpy).toHaveBeenCalledWith(
            TestEntity,
            expectedFilter,
            { limit: 11, bookmark: undefined },
            expectedSort,
          );
          expect(dataSource.filteredRecords()).toEqual(refetchedPage0);
        },
      );

      it("should discard a stale request's results if it resolves after a newer request already updated filteredRecords", async () => {
        // Reproduces #4405: the filter can still be resolving asynchronously
        // (e.g. FilterComponent's resource-based filter generation) while an
        // earlier request - started with the not-yet-filtered `dataFilter`
        // default of `{}` - is already in flight against the DB. If that
        // stale, unfiltered response is simply appended once it arrives, its
        // records (e.g. completed Todos) leak into the now-filtered list.
        dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
        const paginator = createFakePaginator(10, 0);
        dataSource.paginator = paginator as unknown as MatPaginator;

        const staleFetch = deferred<{
          records: TestEntity[];
          bookmark?: string;
        }>();
        findTypeSpy.mockReturnValueOnce(staleFetch.promise);
        paginator.initialized.next();
        await flush();
        expect(findTypeSpy).toHaveBeenCalledTimes(1);

        // the real filter resolves only now, invalidating the request above
        const freshFetch = deferred<{
          records: TestEntity[];
          bookmark?: string;
        }>();
        findTypeSpy.mockReturnValueOnce(freshFetch.promise);
        dataSource.dataFilter.set({ completed: { $exists: false } } as any);
        TestBed.tick();
        await flush();
        expect(findTypeSpy).toHaveBeenCalledTimes(2);

        // the correct, filtered request resolves first
        const freshRecords = [new TestEntity("not-completed")];
        freshFetch.resolve({ records: freshRecords, bookmark: "bm-fresh" });
        await flush();
        expect(dataSource.filteredRecords()).toEqual(freshRecords);

        // the stale, unfiltered request (which could include completed records) resolves late
        staleFetch.resolve({
          records: [new TestEntity("stale-completed")],
          bookmark: "bm-stale",
        });
        await flush();

        // the stale response must not be merged in on top of the correct data
        expect(dataSource.filteredRecords()).toEqual(freshRecords);
      });

      it("should clear filteredRecords immediately, even before a paginator is bound", () => {
        dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
        // simulate already having some (stale) records, e.g. from a previous config
        dataSource.filteredRecords.set([new TestEntity("stale")]);

        (dataSource as any).updateSort("name", "asc");

        expect(dataSource.filteredRecords()).toEqual([]);
      });
    });
  });

  it("should keep the order of the records as sorted by the database", async () => {
    dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
    // the database collates case-insensitively, a plain JS comparison would put "Ben" first
    const sortedByDb = ["anna", "Ben", "carla"].map((name) =>
      TestEntity.create(name),
    );
    findTypeSpy.mockResolvedValue({ records: sortedByDb, bookmark: "bm" });
    const sort = TestBed.runInInjectionContext(() => new MatSort());
    sort.active = "name";
    sort.direction = "asc";
    dataSource.sort = sort;

    const paginator = createFakePaginator(10, 0);
    dataSource.paginator = paginator as unknown as MatPaginator;
    paginator.initialized.next();
    await flush();

    expect(dataSource.renderedRows()).toEqual(sortedByDb);
  });

  it("should send only a single request even when config, filter and sort change during init", async () => {
    // simulate the burst of triggers that fire while a list view initializes
    const paginator = createFakePaginator(10, 0);
    dataSource.paginator = paginator as unknown as MatPaginator;
    dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
    paginator.initialized.next();
    TestBed.tick();
    dataSource.dataFilter.set({ isActive: true } as any);
    TestBed.tick();
    dataSource.dataFilter.set({ isActive: true, name: "abc" } as any);
    TestBed.tick();

    // no request yet - it is coalesced/debounced
    expect(findTypeSpy).not.toHaveBeenCalled();

    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();

    // the many triggers resulted in exactly one DB request
    expect(findTypeSpy).toHaveBeenCalledOnce();
  });

  it("should set isLoading while a DB request is running and clear it afterwards", async () => {
    expect(dataSource.isLoading()).toBe(false);

    // configuring the source triggers a DB request (findType)
    dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
    TestBed.tick();

    expect(dataSource.isLoading()).toBe(true);

    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();

    expect(dataSource.isLoading()).toBe(false);
  });

  it("should set isLoading again when the filter changes", async () => {
    // resetPaginationCache() only re-triggers a load once a paginator is bound
    const paginator = createFakePaginator(10, 0);
    dataSource.paginator = paginator as unknown as MatPaginator;
    dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
    paginator.initialized.next();
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    expect(dataSource.isLoading()).toBe(false);

    // a filter change makes a new DB request
    dataSource.dataFilter.set({ name: "test" } as any);
    TestBed.tick();

    expect(dataSource.isLoading()).toBe(true);

    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();

    expect(dataSource.isLoading()).toBe(false);
  });

  describe("stale requests do not affect loading/error state of a newer request", () => {
    let snackBarOpen: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      snackBarOpen = vi.fn().mockReturnValue({
        onAction: () => new Subject<void>(),
        dismiss: vi.fn(),
      });
      vi.spyOn(TestBed.inject(MatSnackBar), "open").mockImplementation(
        snackBarOpen as any,
      );
    });

    it("should not show an error toast when a stale request rejects after a newer request already succeeded", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      const paginator = createFakePaginator(10, 0);
      dataSource.paginator = paginator as unknown as MatPaginator;

      const staleFetch = deferred<{
        records: TestEntity[];
        bookmark?: string;
      }>();
      findTypeSpy.mockReturnValueOnce(staleFetch.promise);
      paginator.initialized.next();
      await flush();

      const freshFetch = deferred<{
        records: TestEntity[];
        bookmark?: string;
      }>();
      findTypeSpy.mockReturnValueOnce(freshFetch.promise);
      dataSource.dataFilter.set({ name: "test" } as any);
      TestBed.tick();
      await flush();

      // the newer, now-relevant request succeeds
      freshFetch.resolve({ records: [], bookmark: undefined });
      await flush();
      expect(dataSource.isLoading()).toBe(false);
      expect(snackBarOpen).not.toHaveBeenCalled();

      // the older, superseded request fails only afterwards
      staleFetch.reject(new Error("stale request failed"));
      await flush();

      // must not surface an error for data that is no longer relevant
      expect(snackBarOpen).not.toHaveBeenCalled();
      expect(dataSource.isLoading()).toBe(false);
    });

    it("should not clear isLoading when a stale request resolves while a newer request is still pending", async () => {
      dataSource.loadRecordConfig.set({ entityCtr: TestEntity });
      const paginator = createFakePaginator(10, 0);
      dataSource.paginator = paginator as unknown as MatPaginator;

      const staleFetch = deferred<{
        records: TestEntity[];
        bookmark?: string;
      }>();
      findTypeSpy.mockReturnValueOnce(staleFetch.promise);
      paginator.initialized.next();
      await flush();

      const freshFetch = deferred<{
        records: TestEntity[];
        bookmark?: string;
      }>();
      findTypeSpy.mockReturnValueOnce(freshFetch.promise);
      dataSource.dataFilter.set({ name: "test" } as any);
      TestBed.tick();
      await flush();
      expect(dataSource.isLoading()).toBe(true);

      // the stale request settles first, while the newer one is still pending
      staleFetch.resolve({ records: [], bookmark: undefined });
      await flush();

      // the still-relevant, newer request has not finished yet
      expect(dataSource.isLoading()).toBe(true);

      freshFetch.resolve({ records: [], bookmark: undefined });
      await flush();
      expect(dataSource.isLoading()).toBe(false);
    });
  });
});
