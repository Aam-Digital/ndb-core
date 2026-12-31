import { Component, effect, input, untracked } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { HelpButtonComponent } from "#src/app/core/common-components/help-button/help-button.component";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { RangeConfig } from "#src/app/core/common-components/entity-form/dynamic-form-validators/range-config";
import { ValidatorSettingComponent } from "./validator-setting";
import { joinRange, newRangeParts } from "./range-setting";

/** Setting of a validation rule that is a range of numbers (e.g. the lowest and highest value of a number field). */
@DynamicComponent("NumberRangeValidatorSetting")
@Component({
  selector: "app-number-range-validator-setting",
  imports: [
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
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
        <input formControlName="min" matInput type="number" />
      </mat-form-field>
      <mat-form-field floatLabel="always">
        <mat-label i18n>Maximum</mat-label>
        <input formControlName="max" matInput type="number" />
        @if (description()) {
          <app-help-button matSuffix [text]="description()" />
        }
      </mat-form-field>
    </form>
  `,
})
export class NumberRangeValidatorSettingComponent implements ValidatorSettingComponent<
  RangeConfig<number>
> {
  readonly formControl =
    input.required<FormControl<RangeConfig<number> | null>>();
  readonly label = input.required<string>();
  readonly description = input<string>();

  protected readonly parts = newRangeParts<number>();

  constructor() {
    effect((onCleanup) => {
      const control = this.formControl();
      untracked(() =>
        this.parts.setValue(
          { min: control.value?.min ?? null, max: control.value?.max ?? null },
          { emitEvent: false },
        ),
      );
      const sub = this.parts.valueChanges.subscribe((ends) => {
        control.setValue(joinRange(ends));
        control.markAsDirty();
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
