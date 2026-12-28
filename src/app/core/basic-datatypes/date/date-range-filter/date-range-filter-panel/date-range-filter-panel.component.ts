import {
  Component,
  computed,
  inject,
  Injectable,
  ChangeDetectionStrategy,
  signal,
} from "@angular/core";
import {
  DateRange,
  DefaultMatCalendarRangeStrategy,
  MAT_DATE_RANGE_SELECTION_STRATEGY,
  MatDatepickerModule,
  MatDateSelectionModel,
  MatRangeDateSelectionModel,
} from "@angular/material/datepicker";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { DateRangeFilterConfigOption } from "../../../../entity-list/EntityListConfig";
import { FormsModule } from "@angular/forms";
import { dateToString } from "../../../../../utils/utils";
import { calculateDateRange, DateRangeOption } from "./date-range-utils";
import { EMPTY_FILTER_OPTION_KEY } from "app/core/filter/filters/filters";
import { DatePipe } from "@angular/common";
import { DateRangeHistoryService } from "../date-range-history.service";
import { RecentDateRange } from "../recent-date-ranges";

export const defaultDateFilters: DateRangeFilterConfigOption[] = [
  {
    label: $localize`:Filter label:Today`,
  },
  {
    startOffsets: [{ amount: 0, unit: "weeks" }],
    endOffsets: [{ amount: 0, unit: "weeks" }],
    label: $localize`:Filter label:This week`,
  },
  {
    startOffsets: [{ amount: -1, unit: "weeks" }],
    label: $localize`:Filter label:Since last week`,
  },
  {
    startOffsets: [{ amount: 0, unit: "months" }],
    endOffsets: [{ amount: 0, unit: "months" }],
    label: $localize`:Filter label:This month`,
  },
  {
    startOffsets: [{ amount: -1, unit: "months" }],
    endOffsets: [{ amount: -1, unit: "months" }],
    label: $localize`:Filter label:Last month`,
  },
];

/**
 * Shows the range up to the day that is hovered, after the start date was picked in the calendar.
 * If that day is before the start date, the range is shown the other way round, as the panel orders the picked dates.
 *
 * Dragging the ends of a selected range is not supported, so that is not previewed either.
 */
@Injectable()
export class RangePreviewStrategy extends DefaultMatCalendarRangeStrategy<Date> {
  override createPreview(
    activeDate: Date | null,
    currentRange: DateRange<Date>,
  ): DateRange<Date> {
    if (!currentRange.start || currentRange.end || !activeDate) {
      return new DateRange(null, null);
    }
    return activeDate < currentRange.start
      ? new DateRange(activeDate, currentRange.start)
      : new DateRange(currentRange.start, activeDate);
  }

  override createDrag(): null {
    return null;
  }
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-date-range-filter-panel",
  templateUrl: "./date-range-filter-panel.component.html",
  styleUrls: ["./date-range-filter-panel.component.scss"],
  providers: [
    { provide: MatDateSelectionModel, useClass: MatRangeDateSelectionModel },
    {
      provide: MAT_DATE_RANGE_SELECTION_STRATEGY,
      useClass: RangePreviewStrategy,
    },
  ],
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatDatepickerModule,
    FormsModule,
    DatePipe,
  ],
})
export class DateRangeFilterPanelComponent {
  readonly emptyFilterOptionKey = EMPTY_FILTER_OPTION_KEY;
  // Dialog input data (plain DTO) instead of full DateFilter instance
  private readonly data = inject<any>(MAT_DIALOG_DATA) as {
    selectedOptionValues?: string[];
    selectedOption?: DateRangeFilterConfigOption;
    dateRange?: DateRange<Date>;
    rangeOptions?: DateRangeOption[];
    /**
     * For selecting the dates of a field rather than a filter:
     * no "All" option, and without given dates nothing is selected initially.
     */
    hideAllOption?: boolean;
    /** a range shaded in the calendar while no predefined range is hovered (e.g. the period of a parent record) */
    highlightRange?: DateRange<Date>;
  };
  private dialogRef =
    inject<MatDialogRef<DateRangeFilterPanelComponent>>(MatDialogRef);

  readonly showAllOption = !this.data?.hideAllOption;
  private readonly dateRangeHistory = inject(DateRangeHistoryService);
  readonly recentRanges = computed(() =>
    this.showAllOption ? this.dateRangeHistory.getRecentRanges() : [],
  );

  selectedRangeValue = signal<DateRange<Date>>(
    this.showAllOption
      ? new DateRange(
          this.data?.dateRange?.start ?? new Date("1900-01-01"),
          this.data?.dateRange?.end ?? new Date("2999-12-31"),
        )
      : new DateRange(
          this.data?.dateRange?.start ?? null,
          this.data?.dateRange?.end ?? null,
        ),
  );
  selectedOption = signal<DateRangeFilterConfigOption | undefined>(
    this.data?.selectedOption,
  );
  selectedOptionValues = signal<string[]>(
    this.data?.selectedOptionValues ?? [],
  );
  rangeOptions = signal<DateRangeOption[]>(this.data?.rangeOptions ?? []);
  private readonly highlightRange =
    this.data?.highlightRange ?? new DateRange<Date>(null, null);
  comparisonRange = signal<DateRange<Date>>(this.highlightRange);

  /** the month shown first: for a field its start date, else the highlighted range (a filter starts at today) */
  readonly startAt: Date | null = this.showAllOption
    ? null
    : (this.data?.dateRange?.start ?? this.highlightRange.start ?? null);

  /**
   * A start date is picked but no end date yet, so the period can be saved as still ongoing.
   * Only offered for a field, as a filter does not have an open-ended range.
   */
  readonly canSaveWithoutEnd = computed(
    () => !!this.selectedRangeValue().start && !this.selectedRangeValue().end,
  );

  preselectRange(dateRangeOption: DateRangeOption): void {
    this.comparisonRange.set(calculateDateRange(dateRangeOption));
  }

  preselectAllRange(): void {
    this.comparisonRange.set(
      new DateRange(new Date("1900-01-01"), new Date("2999-12-31")),
    );
  }

  unselectRange() {
    this.comparisonRange.set(this.highlightRange);
  }

  selectRecentRange(range: RecentDateRange): void {
    if (!this.showAllOption) {
      return;
    }

    this.applyCustomRange([range.start, range.end]);
  }

  private applyCustomRange(values: string[]): void {
    if (this.showAllOption) {
      this.dateRangeHistory.remember(values);
    }
    this.selectedOptionValues.set(values);
    this.dialogRef.close({ selectedOptionValues: values });
  }

  selectRangeAndClose(index: number | "all" | "empty"): void {
    let result: string[] = [];
    if (typeof index === "number") {
      result = [index.toString()];
    } else if (index === "empty") {
      result = [EMPTY_FILTER_OPTION_KEY];
    } else {
      result = [];
    }
    this.selectedOptionValues.set(result);
    this.dialogRef.close({ selectedOptionValues: result });
  }

  /** Close with only the start date, encoded like a manually entered range with a missing date. */
  saveWithoutEndDate(): void {
    const start = this.selectedRangeValue().start;
    if (!start) {
      return;
    }
    const result = [dateToString(start), ""];
    this.selectedOptionValues.set(result);
    this.dialogRef.close({ selectedOptionValues: result });
  }

  selectedRangeChange(selectedDate: Date): void {
    const current = this.selectedRangeValue();
    if (!current?.start || current?.end) {
      this.selectedRangeValue.set(new DateRange(selectedDate, null));
    } else {
      const start: Date = current.start as Date;
      const resultValues =
        start < selectedDate
          ? [dateToString(start), dateToString(selectedDate)]
          : [dateToString(selectedDate), dateToString(start)];
      this.applyCustomRange(resultValues);
    }
  }
}
