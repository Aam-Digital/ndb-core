import { ComponentFixture, TestBed } from "@angular/core/testing";

import {
  DateRangeFilterPanelComponent,
  defaultDateFilters,
  RangePreviewStrategy,
} from "./date-range-filter-panel.component";
import { vi } from "vitest";
import { DateRangeFilterConfigOption } from "../../../../entity-list/EntityListConfig";
import { calculateDateRange } from "./date-range-utils";
import { DateAdapter, MatNativeDateModule } from "@angular/material/core";
import { MAT_DIALOG_DATA, MatDialogRef } from "@angular/material/dialog";
import { TestbedHarnessEnvironment } from "@angular/cdk/testing/testbed";
import { HarnessLoader } from "@angular/cdk/testing";
import {
  DateRange,
  MatDateRangeSelectionStrategy,
} from "@angular/material/datepicker";
import { MatCalendarHarness } from "@angular/material/datepicker/testing";
import moment from "moment";
import { EMPTY_FILTER_OPTION_KEY } from "app/core/filter/filters/filters";
import { SessionSubject } from "app/core/session/auth/session-info";
import { LOCAL_STORAGE_TOKEN } from "#src/app/utils/di-tokens";

import { DateFilter } from "app/core/filter/filters/dateFilter";

describe("DateRangeFilterPanelComponent", () => {
  let component: DateRangeFilterPanelComponent;
  let fixture: ComponentFixture<DateRangeFilterPanelComponent>;
  let loader: HarnessLoader;
  let dateFilter: DateFilter<any>;
  let dialogCloseSpy: ReturnType<typeof vi.fn>;
  let session: SessionSubject;
  let stored: Map<string, string>;

  beforeEach(async () => {
    dateFilter = new DateFilter("test", "Test", defaultDateFilters);
    dateFilter.selectedOptionValues = ["1"];
    stored = new Map<string, string>();
    session = new SessionSubject();
    session.next({ id: "demo-admin", name: "demo-admin", roles: [] });
    vi.useFakeTimers();
    vi.setSystemTime(moment("2023-04-08").toDate());
    await TestBed.configureTestingModule({
      imports: [MatNativeDateModule],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            selectedOptionValues: dateFilter.selectedOptionValues,
            selectedOption: defaultDateFilters[1],
            dateRange: dateFilter.getDateRange(),
            rangeOptions: defaultDateFilters,
          },
        },
        { provide: MatDialogRef, useValue: { close: (v: any) => undefined } },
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
    fixture = TestBed.createComponent(DateRangeFilterPanelComponent);
    loader = TestbedHarnessEnvironment.loader(fixture);
    component = fixture.componentInstance;
    // spy on the injected dialogRef.close
    const dialogRef = TestBed.inject(MatDialogRef) as any;
    dialogCloseSpy = vi.spyOn(dialogRef, "close");
    fixture.detectChanges();
  });

  afterEach(() => vi.useRealTimers());

  it("should highlight the currently selected option", () => {
    expect(component.selectedOption()).toEqual(defaultDateFilters[1]);
  });

  it("should set selected dates on the component", () => {
    const fromDate = moment().startOf("month");
    const toDate = moment().startOf("month").add(13, "days");
    component.selectedRangeValue.set(
      new DateRange(fromDate.toDate(), toDate.toDate()),
    );
    expect(component.selectedRangeValue().start).toEqual(fromDate.toDate());
    expect(component.selectedRangeValue().end).toEqual(toDate.toDate());
  });

  it("should set the manually selected dates", async () => {
    const calendar = await loader.getHarness(MatCalendarHarness);
    const cells = await calendar.getCells();
    await cells[7].select();
    await cells[12].select();
    // component should close the dialog with selectedOptionValues for the selected dates
    expect(dialogCloseSpy).toHaveBeenCalled();
    const calledWith = dialogCloseSpy.mock.calls[0][0];
    expect(calledWith).toHaveProperty("selectedOptionValues");
    expect(calledWith.selectedOptionValues).toEqual([
      moment("2023-04-08").format("YYYY-MM-DD"),
      moment("2023-04-13").format("YYYY-MM-DD"),
    ]);
  });

  describe("recent custom date ranges", () => {
    const expectedRange = { start: "2023-04-08", end: "2023-04-13" };

    function chooseRange(panel: DateRangeFilterPanelComponent): void {
      panel.selectedRangeChange(new Date(2023, 3, 13));
      panel.selectedRangeChange(new Date(2023, 3, 8));
    }

    it("remembers the range for an account without a linked entity and applies it after reopening", () => {
      chooseRange(component);
      expect(dialogCloseSpy).toHaveBeenCalledWith({
        selectedOptionValues: ["2023-04-08", "2023-04-13"],
      });
      expect(stored.get("recent-date-ranges:account:demo-admin")).toEqual(
        JSON.stringify([expectedRange]),
      );

      fixture.destroy();
      const reopened = TestBed.createComponent(DateRangeFilterPanelComponent);
      reopened.detectChanges();
      expect(reopened.componentInstance.recentRanges()).toEqual([
        expectedRange,
      ]);
      const button = reopened.nativeElement.querySelector(
        ".recent-ranges button",
      );
      expect(button).not.toBeNull();
      dialogCloseSpy.mockClear();
      button.click();
      expect(dialogCloseSpy).toHaveBeenCalledWith({
        selectedOptionValues: ["2023-04-08", "2023-04-13"],
      });
      reopened.destroy();
    });

    it("does not expose the previous account's history after a session change", () => {
      chooseRange(component);
      const reopened = TestBed.createComponent(DateRangeFilterPanelComponent);
      reopened.detectChanges();
      expect(reopened.componentInstance.recentRanges()).toEqual([
        expectedRange,
      ]);

      session.next({ id: "another-user", name: "another-user", roles: [] });
      reopened.detectChanges();
      expect(reopened.componentInstance.recentRanges()).toEqual([]);
      expect(reopened.nativeElement.querySelector(".recent-ranges")).toBeNull();

      session.next(undefined);
      reopened.detectChanges();
      expect(reopened.componentInstance.recentRanges()).toEqual([]);

      session.next({ id: "demo-admin", name: "demo-admin", roles: [] });
      reopened.detectChanges();
      expect(reopened.componentInstance.recentRanges()).toEqual([
        expectedRange,
      ]);
      reopened.destroy();
    });

    it("does not save presets, empty selections or All", () => {
      component.selectRangeAndClose(0);
      component.selectRangeAndClose("empty");
      component.selectRangeAndClose("all");
      expect(stored.size).toBe(0);
    });

    it("does not offer or record history when editing an entity date field", () => {
      chooseRange(component);
      Object.assign(TestBed.inject(MAT_DIALOG_DATA), {
        hideAllOption: true,
        dateRange: undefined,
      });
      const fieldPanel = TestBed.createComponent(DateRangeFilterPanelComponent);
      fieldPanel.detectChanges();
      expect(
        fieldPanel.nativeElement.querySelector(".recent-ranges"),
      ).toBeNull();

      fieldPanel.componentInstance.selectedRangeChange(new Date(2023, 3, 20));
      fieldPanel.componentInstance.selectedRangeChange(new Date(2023, 3, 22));
      expect(stored.get("recent-date-ranges:account:demo-admin")).toEqual(
        JSON.stringify([expectedRange]),
      );
      fieldPanel.destroy();
    });
  });

  describe("a period without an end date", () => {
    const day = (date: number) => new Date(2023, 3, date);

    it.each<[string, DateRange<Date>, boolean]>([
      ["only a start date is picked", new DateRange(day(10), null), true],
      ["the range is complete", new DateRange(day(10), day(15)), false],
      ["no date is picked", new DateRange(null, null), false],
    ])("can be saved while %s: %s", (_, selected, expected) => {
      component.selectedRangeValue.set(selected);

      expect(component.canSaveWithoutEnd()).toBe(expected);
    });

    it("closes with the start date and an empty end date", () => {
      component.selectedRangeValue.set(new DateRange(day(10), null));

      component.saveWithoutEndDate();

      expect(dialogCloseSpy).toHaveBeenCalledWith({
        selectedOptionValues: ["2023-04-10", ""],
      });
    });
  });

  it("should set the dates selected via the preset options", async () => {
    component.selectRangeAndClose(0);
    expect(dialogCloseSpy).toHaveBeenCalledWith({
      selectedOptionValues: ["0"],
    });
  });

  it("should set the comparison range when hovering over an option", () => {
    const option: DateRangeFilterConfigOption = {
      endOffsets: [{ amount: 1, unit: "months" }],
      label: "This and the coming month",
    };

    component.preselectRange(option);

    const expectedRange = calculateDateRange(option);
    expect(component.comparisonRange()).toEqual(expectedRange);
  });

  it("should set a full comparison range when hovering over the 'all' option ", () => {
    component.preselectAllRange();

    expect(component.comparisonRange()).toEqual(
      new DateRange(new Date("1900-01-01"), new Date("2999-12-31")),
    );
  });

  it("should return empty array as filter.selectedOption when 'all' option has been chosen", async () => {
    component.selectRangeAndClose("all");
    expect(dialogCloseSpy).toHaveBeenCalledWith({ selectedOptionValues: [] });
  });

  describe("preview of the range while hovering the end date", () => {
    const strategy = () =>
      new RangePreviewStrategy(TestBed.inject(DateAdapter));
    const day = (date: number) => new Date(2023, 3, date);

    it.each([
      ["a later date", day(20), new DateRange(day(10), day(20))],
      [
        "an earlier date, as the panel orders the picked dates",
        day(5),
        new DateRange(day(5), day(10)),
      ],
      [
        "no date (the mouse left the calendar)",
        null,
        new DateRange(null, null),
      ],
    ])(
      "should preview the range up to %s after the start date was picked",
      (_, hovered, expected) => {
        expect(
          strategy().createPreview(hovered, new DateRange(day(10), null)),
        ).toEqual(expected);
      },
    );

    it("should not preview a drag of the selected range, as the panel does not move the selected dates", () => {
      // as the calendar uses the strategy
      const calendarStrategy: MatDateRangeSelectionStrategy<Date> = strategy();

      expect(
        calendarStrategy.createDrag?.(
          day(10),
          new DateRange(day(10), day(15)),
          day(12),
          new Event("mousemove"),
        ),
      ).toBeNull();
    });

    it.each([
      ["both dates are selected", new DateRange(day(10), day(15))],
      ["no date is selected", new DateRange(null, null)],
    ])("should not preview a range if %s", (_, selected) => {
      expect(strategy().createPreview(day(20), selected)).toEqual(
        new DateRange(null, null),
      );
    });
  });

  it("should leave out the 'All' option when selecting the dates of a field", () => {
    Object.assign(TestBed.inject(MAT_DIALOG_DATA), {
      hideAllOption: true,
      dateRange: undefined,
    });
    const fieldPanel = TestBed.createComponent(DateRangeFilterPanelComponent);
    fieldPanel.detectChanges();

    const buttonLabels = [
      ...fieldPanel.nativeElement.querySelectorAll("button"),
    ].map((button: HTMLElement) => button.textContent.trim());
    expect(buttonLabels).not.toContain("All");
    expect(fieldPanel.componentInstance.selectedRangeValue()).toEqual(
      new DateRange(null, null),
    );
  });

  it("shades the given range in the calendar while no predefined range is hovered", () => {
    const parentPeriod = new DateRange(
      new Date(2023, 2, 1),
      new Date(2023, 4, 31),
    );
    Object.assign(TestBed.inject(MAT_DIALOG_DATA), {
      highlightRange: parentPeriod,
    });
    const panel = TestBed.createComponent(
      DateRangeFilterPanelComponent,
    ).componentInstance;
    expect(panel.comparisonRange()).toEqual(parentPeriod);

    panel.preselectRange(defaultDateFilters[0]);
    panel.unselectRange();

    expect(panel.comparisonRange()).toEqual(parentPeriod);
  });

  it.each<[string, object, Date | null]>([
    ["a filter", {}, null],
    [
      "a field without dates, on the highlighted range",
      { hideAllOption: true, dateRange: undefined },
      new Date(2023, 2, 1),
    ],
    [
      "a field with dates, on its start date",
      {
        hideAllOption: true,
        dateRange: new DateRange(new Date(2022, 5, 1), null),
      },
      new Date(2022, 5, 1),
    ],
  ])("opens the calendar of %s", (_, data, expectedStart) => {
    Object.assign(TestBed.inject(MAT_DIALOG_DATA), data, {
      highlightRange: new DateRange(
        new Date(2023, 2, 1),
        new Date(2023, 4, 31),
      ),
    });
    const panel = TestBed.createComponent(
      DateRangeFilterPanelComponent,
    ).componentInstance;

    expect(panel.startAt).toEqual(expectedStart);
  });

  it("should set empty option when selected", () => {
    component.selectRangeAndClose("empty");
    expect(dialogCloseSpy).toHaveBeenCalledWith({
      selectedOptionValues: [EMPTY_FILTER_OPTION_KEY],
    });
  });

  it("should correctly calculate date ranges based on the config", () => {
    let res = calculateDateRange({ label: "Today" });
    let fromDate = moment().startOf("day").toDate();
    let toDate = moment().endOf("day").toDate();
    expect(res).toEqual(new DateRange(fromDate, toDate));

    let mockedToday = moment("2023-06-08").toDate();
    vi.setSystemTime(mockedToday);

    res = calculateDateRange({
      startOffsets: [{ amount: 0, unit: "weeks" }],
      endOffsets: [{ amount: 0, unit: "weeks" }],
      label: "This week",
    });
    fromDate = moment("2023-06-04").startOf("day").toDate();
    toDate = moment("2023-06-10").endOf("day").toDate();
    expect(res).toEqual(new DateRange(fromDate, toDate));

    res = calculateDateRange({
      startOffsets: [{ amount: 1, unit: "weeks" }],
      endOffsets: [{ amount: 1, unit: "weeks" }],
      label: "Next week",
    });
    fromDate = moment("2023-06-11").startOf("day").toDate();
    toDate = moment("2023-06-17").endOf("day").toDate();
    expect(res).toEqual(new DateRange(fromDate, toDate));

    res = calculateDateRange({
      endOffsets: [
        { amount: -2, unit: "week" },
        { amount: 3, unit: "months" },
      ],
      label:
        "From today until endOf(today minus 2 weeks) and then endOf(this date plus 3 months)",
    });
    fromDate = moment("2023-06-08").startOf("day").toDate();
    toDate = moment("2023-08-26").endOf("day").toDate();
    expect(res).toEqual(new DateRange(fromDate, toDate));

    res = calculateDateRange({
      endOffsets: [
        { amount: 3, unit: "months" },
        { amount: -2, unit: "week" },
      ],
      label:
        "From today until endOf(today minus 2 weeks) and then endOf(this date plus 3 months)",
    });
    fromDate = moment("2023-06-08").startOf("day").toDate();
    toDate = moment("2023-08-31").endOf("day").toDate();
    expect(res).toEqual(new DateRange(fromDate, toDate));
  });
});
