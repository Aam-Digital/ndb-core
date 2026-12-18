import { Component, computed, effect, input, untracked } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { HelpButtonComponent } from "#src/app/core/common-components/help-button/help-button.component";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { EditDateComponent } from "#src/app/core/basic-datatypes/date/edit-date/edit-date.component";
import { EditMonthComponent } from "#src/app/core/basic-datatypes/month/edit-month/edit-month.component";
import { MonthDatatype } from "#src/app/core/basic-datatypes/month/month.datatype";
import { parseToDate } from "#src/app/core/basic-datatypes/date/date-range.validator";
import { RangeConfig } from "#src/app/core/common-components/entity-form/dynamic-form-validators/range-config";
import { EntitySchemaField } from "#src/app/core/entity/schema/entity-schema-field";
import { dateToString } from "#src/app/utils/utils";
import { ValidatorSettingComponent } from "./validator-setting";
import { joinRange, newRangeParts } from "./range-setting";

/** Setting of a validation rule that is a range of dates, or of months for a month field. */
@DynamicComponent("DateRangeValidatorSetting")
@Component({
  selector: "app-date-range-validator-setting",
  imports: [
    MatFormFieldModule,
    ReactiveFormsModule,
    EditDateComponent,
    EditMonthComponent,
    HelpButtonComponent,
  ],
  template: `
    <form
      [formGroup]="parts"
      class="flex-row flex-wrap align-center gap-regular"
    >
      <span>{{ label() }}</span>
      <mat-form-field floatLabel="always">
        <mat-label i18n>Minimum</mat-label>
        @if (isMonth()) {
          <app-edit-month formControlName="min" />
        } @else {
          <app-edit-date formControlName="min" />
        }
      </mat-form-field>
      <mat-form-field floatLabel="always">
        <mat-label i18n>Maximum</mat-label>
        @if (isMonth()) {
          <app-edit-month formControlName="max" />
        } @else {
          <app-edit-date formControlName="max" />
        }
        @if (description()) {
          <app-help-button matSuffix [text]="description()" />
        }
      </mat-form-field>
    </form>
  `,
})
export class DateRangeValidatorSettingComponent implements ValidatorSettingComponent<
  RangeConfig<string>
> {
  readonly formControl =
    input.required<FormControl<RangeConfig<string> | null>>();
  readonly label = input.required<string>();
  readonly description = input<string>();
  readonly field = input<EntitySchemaField>();

  protected readonly isMonth = computed(
    () => this.field()?.dataType === MonthDatatype.dataType,
  );

  /**
   * The date inputs edit a Date, but the config stores the day as a text ("2020-03-01", or "$now" for today).
   * The text of an end stays as it is until its date is changed, and is then stored without a time zone.
   */
  protected readonly parts = newRangeParts<Date>();

  constructor() {
    effect((onCleanup) => {
      const control = this.formControl();
      untracked(() =>
        this.parts.setValue(
          {
            min: parseToDate(control.value?.min) ?? null,
            max: parseToDate(control.value?.max) ?? null,
          },
          { emitEvent: false },
        ),
      );
      const sub = this.parts.valueChanges.subscribe((dates) => {
        const current = control.value;
        control.setValue(
          joinRange({
            min: this.textOf(dates.min, current?.min),
            max: this.textOf(dates.max, current?.max),
          }),
        );
        control.markAsDirty();
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  private textOf(date: Date | null, stored?: string): string | null {
    if (!date) {
      return null;
    }
    const storedDate = parseToDate(stored);
    return stored &&
      storedDate &&
      dateToString(storedDate) === dateToString(date)
      ? stored
      : dateToString(date);
  }
}
