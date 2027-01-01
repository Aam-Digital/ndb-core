import { ComponentFixture, TestBed } from "@angular/core/testing";

import { FilterComponent } from "./filter.component";
import { Note } from "../../../child-dev-project/notes/model/note";
import { defaultInteractionTypes } from "../../config/default-config/default-interaction-types";
import { MockedTestingModule } from "../../../utils/mocked-testing.module";
import { ActivatedRoute } from "@angular/router";
import { TestEntity } from "../../../utils/test-utils/TestEntity";
import { StringFilter } from "../filters/stringFilter";
import { FilterGeneratorService } from "../filter-generator/filter-generator.service";
import { Logging } from "../../logging/logging.service";
import { InMemoryDataSource } from "../../common-components/entities-table/data-source/in-memory-data-source";
import { UrlStateService } from "#src/app/utils/url-state/url-state.service";
import { By } from "@angular/platform-browser";
import { ListFilterComponent } from "../list-filter/list-filter.component";
import { FilterConfig } from "../../entity-list/EntityListConfig";

class ActivatedRouteMock {
  public snapshot = {
    queryParams: {},
  };
}

describe("FilterComponent", () => {
  let component: FilterComponent;
  let fixture: ComponentFixture<FilterComponent>;

  let activatedRouteMock = new ActivatedRouteMock();

  beforeEach(async () => {
    activatedRouteMock.snapshot = {
      queryParams: {},
    };

    await TestBed.configureTestingModule({
      imports: [FilterComponent, MockedTestingModule.withState()],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: activatedRouteMock,
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(FilterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  async function setComponentInputs(
    inputs: Partial<{
      entityType: any;
      useUrlQueryParams: boolean;
      filterConfig: any[];
      entities: any[];
      onlyShowRelevantFilterOptions: boolean;
      filterObj: any;
    }>,
  ) {
    if (inputs.entityType !== undefined) {
      fixture.componentRef.setInput("entityType", inputs.entityType);
    }
    if (inputs.useUrlQueryParams !== undefined) {
      fixture.componentRef.setInput(
        "useUrlQueryParams",
        inputs.useUrlQueryParams,
      );
    }
    if (inputs.filterConfig !== undefined) {
      fixture.componentRef.setInput("filterConfig", inputs.filterConfig);
    }
    if (inputs.entities !== undefined) {
      fixture.componentRef.setInput("entities", inputs.entities);
    }
    if (inputs.onlyShowRelevantFilterOptions !== undefined) {
      fixture.componentRef.setInput(
        "onlyShowRelevantFilterOptions",
        inputs.onlyShowRelevantFilterOptions,
      );
    }
    if (inputs.filterObj !== undefined) {
      fixture.componentRef.setInput("filterObj", inputs.filterObj);
    }

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it("should have no filter selected when url params are empty", async () => {
    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "category" }],
    });

    expect(component.filterSelections().length).toBe(1);
    expect(component.filterSelections()[0].name).toBe("category");
    expect(component.filterSelections()[0].selectedOptionValues).toHaveLength(
      0,
    );
  });

  const createPrebuiltFilterConfigs = (count: number): FilterConfig[] =>
    Array.from({ length: count }, (_, index) => {
      const id = `customFilter${index + 1}`;
      return {
        id,
        label: `Filter ${index + 1}`,
        type: "prebuilt",
        options: [
          { key: "a", label: "A", filter: { [id]: "a" } },
          { key: "b", label: "B", filter: { [id]: "b" } },
        ],
      };
    });

  const getToggleButton = (): HTMLButtonElement | undefined =>
    Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll("button"),
    ).find((button) =>
      /Filter Options|Show Less/.test(button.textContent ?? ""),
    );

  it.each([
    [false, 4, false],
    [true, 3, false],
    [true, 4, true],
  ])(
    "shows the toggle only when collapsible and more than three filters exist (%s, %i)",
    async (collapsible, count, expectToggle) => {
      fixture.componentRef.setInput("collapsible", collapsible);
      await setComponentInputs({
        entityType: TestEntity,
        filterConfig: createPrebuiltFilterConfigs(count),
      });

      expect(component.filterSelections()).toHaveLength(count);
      expect(!!getToggleButton()).toBe(expectToggle);
      expect(
        fixture.nativeElement.querySelectorAll("app-list-filter"),
      ).toHaveLength(count);
    },
  );

  it("hides filters beyond the first three until Filter Options is clicked", async () => {
    fixture.componentRef.setInput("collapsible", true);
    await setComponentInputs({
      entityType: TestEntity,
      filterConfig: createPrebuiltFilterConfigs(5),
    });

    const additionalFilters: HTMLElement = fixture.nativeElement.querySelector(
      ".additional-filters",
    );
    expect(additionalFilters.hidden).toBe(true);
    expect(additionalFilters.querySelectorAll("app-list-filter")).toHaveLength(
      2,
    );
    expect(getToggleButton().textContent).toContain("Filter Options");
    expect(getToggleButton().getAttribute("aria-expanded")).toBe("false");

    getToggleButton().click();
    fixture.detectChanges();
    expect(additionalFilters.hidden).toBe(false);
    expect(getToggleButton().textContent).toContain("Show Less");
    expect(getToggleButton().getAttribute("aria-expanded")).toBe("true");

    getToggleButton().click();
    fixture.detectChanges();
    expect(additionalFilters.hidden).toBe(true);
    expect(getToggleButton().textContent).toContain("Filter Options");
    expect(getToggleButton().getAttribute("aria-expanded")).toBe("false");

    // each configured filter is rendered exactly once
    expect(
      fixture.nativeElement.querySelectorAll("app-list-filter"),
    ).toHaveLength(5);
  });

  it("preserves selections of hidden filters across expand and collapse", async () => {
    fixture.componentRef.setInput("collapsible", true);
    const emittedFilters: unknown[] = [];
    component.filterObjChange.subscribe((filter) =>
      emittedFilters.push(filter),
    );

    await setComponentInputs({
      entityType: TestEntity,
      filterConfig: createPrebuiltFilterConfigs(4),
    });

    component.filterOptionSelected(component.filterSelections()[3], ["a"]);
    fixture.detectChanges();
    expect(emittedFilters.at(-1)).toEqual({ customFilter4: "a" });

    getToggleButton().click();
    fixture.detectChanges();
    const fourthFilterComponent = fixture.debugElement.queryAll(
      By.directive(ListFilterComponent),
    )[3].componentInstance as ListFilterComponent<TestEntity>;
    expect(fourthFilterComponent.filterConfig().selectedOptionValues).toEqual([
      "a",
    ]);

    getToggleButton().click();
    fixture.detectChanges();
    expect(component.filterSelections()[3].selectedOptionValues).toEqual(["a"]);
    expect(emittedFilters.at(-1)).toEqual({ customFilter4: "a" });
  });

  it("should load url params and set single filter value", async () => {
    activatedRouteMock.snapshot = {
      queryParams: {
        category: "foo",
      },
    };

    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "category" }],
    });

    expect(component.filterSelections().length).toBe(1);
    expect(component.filterSelections()[0].name).toBe("category");
    expect(component.filterSelections()[0].selectedOptionValues.length).toBe(1);
    expect(component.filterSelections()[0].selectedOptionValues[0]).toBe("foo");
  });

  it("should load url params and set multiple filter value", async () => {
    activatedRouteMock.snapshot = {
      queryParams: {
        category: "foo,bar",
      },
    };

    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "category" }],
    });

    expect(component.filterSelections().length).toBe(1);
    expect(component.filterSelections()[0].name).toBe("category");
    expect(component.filterSelections()[0].selectedOptionValues.length).toBe(2);
    expect(component.filterSelections()[0].selectedOptionValues[0]).toBe("foo");
    expect(component.filterSelections()[0].selectedOptionValues[1]).toBe("bar");
  });

  it("should parse url params for option values that contain commas", async () => {
    // Option values may themselves contain a comma. Selected values are
    // joined by "," in the url, so each value is encoded with
    // encodeURIComponent before being joined - a "," inside a value is thus
    // escaped and not mistaken for the multi-value separator.
    // (using a non-schema property so a SelectableFilter with options is generated)
    const e1 = new TestEntity();
    e1["customStatus"] = "A";
    const e2 = new TestEntity();
    e2["customStatus"] = "A,B";
    const e3 = new TestEntity();
    e3["customStatus"] = "B,C";

    activatedRouteMock.snapshot = {
      queryParams: {
        customStatus: ["A", "B,C"].map(encodeURIComponent).join(","),
      },
    };

    await setComponentInputs({
      entityType: TestEntity,
      entities: [e1, e2, e3],
      useUrlQueryParams: true,
      filterConfig: [{ id: "customStatus" }],
    });

    const customStatusFilter = component
      .filterSelections()
      .find((f) => f.name === "customStatus");
    expect(customStatusFilter.selectedOptionValues).toEqual(["A", "B,C"]);
  });

  it("should encode filter values containing commas before storing them in the url", async () => {
    const urlState = TestBed.inject(UrlStateService);
    const updateUrlParamsSpy = vi.spyOn(urlState, "updateUrlParams");
    await setComponentInputs({
      entityType: TestEntity,
      useUrlQueryParams: true,
      filterConfig: [{ id: "other" }],
    });

    component.filterOptionSelected(component.filterSelections()[0], [
      "Doe, John",
    ]);

    expect(updateUrlParamsSpy).toHaveBeenCalledWith(
      { other: encodeURIComponent("Doe, John") },
      false,
    );
  });

  it("reports removing the last filter also when the parent only listens to filterObjChange", async () => {
    await setComponentInputs({
      entityType: TestEntity,
      filterConfig: [{ id: "other" }],
    });
    const emitted: unknown[] = [];
    component.filterObjChange.subscribe((filter) => emitted.push(filter));

    component.filterOptionSelected(component.filterSelections()[0], ["Doe"]);
    component.filterOptionSelected(component.filterSelections()[0], []);

    expect(emitted).toHaveLength(2);
    expect(emitted[1]).toEqual({});
  });

  it("counts each filter with a selection once, also when its option combines several conditions", async () => {
    const counts: number[] = [];
    component.activeFilterCountChange.subscribe((count) => counts.push(count));

    await setComponentInputs({
      entityType: TestEntity,
      filterConfig: [
        {
          id: "due",
          type: "prebuilt",
          default: "active",
          options: [
            {
              key: "active",
              label: "Active",
              filter: { $and: [{ name: "A" }, { other: "B" }] },
            },
            { key: "all", label: "All", filter: {} },
          ],
        },
        { id: "other" },
      ],
    });
    expect(counts.at(-1)).toBe(1);

    component.filterOptionSelected(component.filterSelections()[1], ["Doe"]);
    fixture.detectChanges();
    expect(counts.at(-1)).toBe(2);

    component.clearAllFilters();
    fixture.detectChanges();
    expect(counts.at(-1)).toBe(0);
  });

  it("should store filters set by their default in the url when the user changes another filter", async () => {
    const urlState = TestBed.inject(UrlStateService);
    const updateUrlParamsSpy = vi.spyOn(urlState, "updateUrlParams");
    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "date", default: "0" }, { id: "category" }],
    });
    const categoryFilter = component
      .filterSelections()
      .find((f) => f.name === "category");

    component.filterOptionSelected(categoryFilter, ["someCategory"]);

    expect(updateUrlParamsSpy).toHaveBeenCalledWith(
      { date: "0", category: "someCategory" },
      false,
    );
  });

  it("should load url params and set no filter value when empty", async () => {
    activatedRouteMock.snapshot = {
      queryParams: {
        category: "",
      },
    };

    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "category" }],
    });

    expect(component.filterSelections().length).toBe(1);
    expect(component.filterSelections()[0].name).toBe("category");
    expect(component.filterSelections()[0].selectedOptionValues).toHaveLength(
      0,
    );
  });

  it("should apply url param filter even when field is not in filterConfig", async () => {
    const e1 = TestEntity.create({ other: "Alipore" });
    const e2 = TestEntity.create({ other: "Delhi" });
    let emittedFilterObj: any;
    component.filterObjChange.subscribe(
      (filterObj) => (emittedFilterObj = filterObj),
    );

    activatedRouteMock.snapshot = {
      queryParams: { other: "Alipore" },
    };

    await setComponentInputs({
      entityType: TestEntity,
      entities: [e1, e2],
      useUrlQueryParams: true,
      filterConfig: [],
      filterObj: {},
    });

    // "other" is a string field, so a StringFilter with a $regex query is applied
    // a single condition needs no $and wrapper
    expect(emittedFilterObj).toEqual({
      other: { $regex: "Alipore", $options: "i" },
    } as any);
  });

  it("should clear default filters when other URL params are present", async () => {
    activatedRouteMock.snapshot = {
      queryParams: { category: "someCategory" },
    };

    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "date", default: "0" }, { id: "category" }],
    });

    const dateFilter = component
      .filterSelections()
      .find((f) => f.name === "date");
    expect(dateFilter.selectedOptionValues).toHaveLength(0);

    const categoryFilter = component
      .filterSelections()
      .find((f) => f.name === "category");
    expect(categoryFilter.selectedOptionValues).toEqual(["someCategory"]);
  });

  it("should keep other filters' defaults when the user selects a filter option", async () => {
    await setComponentInputs({
      entityType: Note,
      useUrlQueryParams: true,
      filterConfig: [{ id: "date", default: "0" }, { id: "category" }],
    });

    const categoryFilter = component
      .filterSelections()
      .find((f) => f.name === "category");
    // In the real app, selecting an option writes it to the URL (async router
    // navigation) and the dropdown closing then fires another change event,
    // which used to read the URL back and clear all other filters.
    // The mocked ActivatedRoute is static and never reflects the component's
    // own navigation, so both steps are simulated manually here:
    component.filterOptionSelected(categoryFilter, ["someCategory"]);

    // 1. the router has now written the selection to the URL
    activatedRouteMock.snapshot = {
      queryParams: { category: "someCategory" },
    };
    // 2. the follow-up change event from the closing dropdown
    component.filterOptionSelected(categoryFilter, ["someCategory"]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const dateFilter = component
      .filterSelections()
      .find((f) => f.name === "date");
    expect(dateFilter.selectedOptionValues).toEqual(["0"]);
  });

  it("should compute available category options and build filterObj", async () => {
    const t1 = defaultInteractionTypes[0];
    const t2 = defaultInteractionTypes[1];
    let emittedFilterObj: any;
    component.filterObjChange.subscribe(
      (filterObj) => (emittedFilterObj = filterObj),
    );

    const n1 = new Note();
    n1.category = t1;
    const n2 = new Note();
    n2.category = t2;

    await setComponentInputs({
      entityType: Note,
      entities: [n1, n2],
      onlyShowRelevantFilterOptions: true,
      filterConfig: [{ id: "category" }],
      filterObj: {},
    });

    const avilableOptions = component
      .filterSelections()
      .find((f) => f.name === "category");
    expect(avilableOptions).toBeTruthy();
    expect((avilableOptions as any).options.length).toBe(2);

    // each option matches the value stored as single value or inside an array
    const optionFilter = (id: string) => ({ "category.id": { $in: [id] } });

    component.filterOptionSelected(avilableOptions, [t1.id]);

    // a single condition needs no $and wrapper
    expect(emittedFilterObj).toEqual(optionFilter(t1.id) as any);

    component.filterOptionSelected(avilableOptions, [t1.id, t2.id]);

    expect(emittedFilterObj).toEqual({
      $or: [optionFilter(t1.id), optionFilter(t2.id)],
    } as any);
  });

  it("should show no filters instead of breaking when they cannot be generated", async () => {
    vi.spyOn(
      TestBed.inject(FilterGeneratorService),
      "generate",
    ).mockRejectedValue(new Error("Failed to fetch from DB"));
    const errorLog = vi.spyOn(Logging, "error").mockImplementation(() => {});

    await setComponentInputs({
      entityType: Note,
      filterConfig: [{ id: "category" }],
    });

    expect(component.filterSelections()).toEqual([]);
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });

  it("clears the free-text search of the data source with the other filters", async () => {
    const dataSource = TestBed.runInInjectionContext(
      () => new InMemoryDataSource<Note>(),
    );
    fixture.componentRef.setInput("dataSource", dataSource);
    await setComponentInputs({ entityType: Note, filterConfig: [] });
    const clearButton = () =>
      Array.from<HTMLElement>(
        fixture.nativeElement.querySelectorAll("button"),
      ).find((button) => button.textContent.includes("Clear"));
    expect(clearButton()).toBeUndefined();

    dataSource.searchText.set("Alipore");
    fixture.detectChanges();
    clearButton().click();

    expect(dataSource.searchText()).toBe("");
  });
});
