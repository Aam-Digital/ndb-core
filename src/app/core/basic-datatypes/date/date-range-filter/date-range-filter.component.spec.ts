import { ComponentFixture, TestBed } from "@angular/core/testing";

import { DateRangeFilterComponent } from "./date-range-filter.component";
import { MatDialog } from "@angular/material/dialog";
import { of } from "rxjs";
import { vi } from "vitest";
import { MatNativeDateModule } from "@angular/material/core";
import { NoopAnimationsModule } from "@angular/platform-browser/animations";
import { defaultDateFilters } from "./date-range-filter-panel/date-range-filter-panel.component";
import moment from "moment";
import { DateFilter } from "app/core/filter/filters/dateFilter";
import { EMPTY_FILTER_OPTION_KEY } from "app/core/filter/filters/filters";
import { DateRangeHistoryService } from "./date-range-history.service";
import { SessionSubject } from "app/core/session/auth/session-info";
import { LOCAL_STORAGE_TOKEN } from "#src/app/utils/di-tokens";
import { mockMatDialog } from "#src/app/utils/test-utils/dialog-mocks";

describe("DateRangeFilterComponent", () => {
  let component: DateRangeFilterComponent<any>;
  let fixture: ComponentFixture<DateRangeFilterComponent<any>>;

  let dialogMock: any;

  beforeEach(async () => {
    dialogMock = mockMatDialog(null);
    const session = new SessionSubject();
    session.next({ id: "test-account", name: "test-account", roles: [] });
    const stored = new Map<string, string>();
    await TestBed.configureTestingModule({
      imports: [MatNativeDateModule, NoopAnimationsModule],
      providers: [
        { provide: MatDialog, useValue: dialogMock },
        { provide: SessionSubject, useValue: session },
        {
          provide: LOCAL_STORAGE_TOKEN,
          useValue: {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => stored.set(key, value),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DateRangeFilterComponent);
    component = fixture.componentInstance;

    fixture.componentRef.setInput(
      "filterConfig",
      new DateFilter<any>("test", "test label", []),
    );

    fixture.detectChanges();
  });

  it("should set the correct date filter when a new option is selected", () => {
    const dateFilter = new DateFilter("test", "Test", defaultDateFilters);

    dateFilter.selectedOptionValues = ["9"];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    expect(component.filterConfig().getFilter()).toEqual(undefined);

    vi.setSystemTime(moment("2023-05-18").toDate());
    dateFilter.selectedOptionValues = ["0"];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    let expectedDataFilter = {
      test: {
        $gte: "2023-05-18",
        $lte: "2023-05-18",
      },
    };
    expect(component.filterConfig().getFilter()).toEqual(expectedDataFilter);

    dateFilter.selectedOptionValues = ["1"];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    expectedDataFilter = {
      test: {
        $gte: "2023-05-14",
        $lte: "2023-05-20",
      },
    };
    expect(component.filterConfig().getFilter()).toEqual(expectedDataFilter);

    dateFilter.selectedOptionValues = [];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    expect(component.filterConfig().getFilter()).toEqual(undefined);
    vi.useRealTimers();
  });

  it("should set the correct date filter when inputting a specific date range via the URL", () => {
    const dateFilter = new DateFilter("test", "test", []);

    dateFilter.selectedOptionValues = ["1", "2", "3"];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    expect(component.filterConfig().getFilter()).toEqual(undefined);

    dateFilter.selectedOptionValues = [];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    expect(component.filterConfig().getFilter()).toEqual(undefined);

    dateFilter.selectedOptionValues = ["2022-9-18", ""];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    let testFilter: {
      $gte?: string;
      $lte?: string;
    } = { $gte: "2022-09-18" };
    let expectedDateFilter = {
      test: testFilter,
    };
    expect(component.filterConfig().getFilter()).toEqual(expectedDateFilter);

    dateFilter.selectedOptionValues = ["", "2023-01-3"];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    testFilter = { $lte: "2023-01-03" };
    expectedDateFilter = {
      test: testFilter,
    };
    expect(component.filterConfig().getFilter()).toEqual(expectedDateFilter);

    dateFilter.selectedOptionValues = ["2022-9-18", "2023-01-3"];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    testFilter = {
      $gte: "2022-09-18",
      $lte: "2023-01-03",
    };
    expectedDateFilter = {
      test: testFilter,
    };
    expect(component.filterConfig().getFilter()).toEqual(expectedDateFilter);

    dateFilter.selectedOptionValues = [EMPTY_FILTER_OPTION_KEY];
    fixture.componentRef.setInput("filterConfig", dateFilter);
    expect(component.filterConfig().getFilter()).toEqual({
      $or: [
        { test: undefined },
        { test: null },
        { test: "" },
        { test: { $exists: false } },
      ],
    });
  });

  it("should set the correct date filter when changing the date range manually", () => {
    fixture.componentRef.setInput(
      "filterConfig",
      new DateFilter("test", "test", []),
    );
    component.fromDate.set(moment("2021-10-28").toDate());
    component.toDate.set(moment("2024-02-12").toDate());

    component.dateChangedManually();

    expect(component.filterConfig().selectedOptionValues).toEqual([
      "2021-10-28",
      "2024-02-12",
    ]);
    let expectedDataFilter = {
      test: {
        $gte: "2021-10-28",
        $lte: "2024-02-12",
      },
    };
    expect(component.filterConfig().getFilter()).toEqual(expectedDataFilter);
    expect(TestBed.inject(DateRangeHistoryService).getRecentRanges()).toEqual([
      { start: "2021-10-28", end: "2024-02-12" },
    ]);
  });

  it("applies dialog result to filterConfig when dialog returns selection", () => {
    const dateFilter = new DateFilter("test", "Test", defaultDateFilters);
    dateFilter.selectedOptionValues = [];
    fixture.componentRef.setInput("filterConfig", dateFilter);

    const emitSpy = vi.spyOn(dateFilter.selectedOptionChange, "emit");

    const result = { selectedOptionValues: ["0"] };
    dialogMock.open.mockReturnValue({ afterClosed: () => of(result) });

    component.openDialog(new Event("click"));

    expect(dateFilter.selectedOptionValues).toEqual(["0"]);
    expect(emitSpy).toHaveBeenCalledWith(["0"]);
  });
});
