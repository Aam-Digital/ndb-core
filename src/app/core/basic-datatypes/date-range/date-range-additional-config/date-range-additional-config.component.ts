import { Component, computed, input, linkedSignal } from "@angular/core";
import { FormControl } from "@angular/forms";
import {
  MatCheckboxModule,
  MatCheckboxChange,
} from "@angular/material/checkbox";
import { MatTooltipModule } from "@angular/material/tooltip";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { AdditionalConfigComponent } from "#src/app/core/admin/admin-entity-details/admin-entity-field/configure-field-additional/additional-config";
import { DateRangeFilterConfigOption } from "#src/app/core/entity-list/EntityListConfig";

/**
 * Settings of a "date-range" field: whether its edit component offers predefined periods
 * (the current and the last month, quarter and year) next to the calendar.
 *
 * They are held in the field's `additional`: an empty list switches the periods off,
 * no value offers the default ones, and a configured list replaces them. Such a list can
 * only be written in the JSON config for now, so it is kept to offer again after a switch off.
 */
@DynamicComponent("DateRangeAdditionalConfig")
@Component({
  selector: "app-date-range-additional-config",
  imports: [MatCheckboxModule, MatTooltipModule],
  templateUrl: "./date-range-additional-config.component.html",
})
export class DateRangeAdditionalConfigComponent implements AdditionalConfigComponent<
  DateRangeFilterConfigOption[]
> {
  readonly formControl =
    input.required<FormControl<DateRangeFilterConfigOption[] | null>>();

  /**
   * Both read from the field's config as the dialog opens: only an empty list switches the
   * periods off, and a configured list is kept to restore when they are switched on again.
   */
  private readonly state = linkedSignal(() => {
    const configured = this.formControl().value;
    const hasCustomPresets = Array.isArray(configured) && configured.length > 0;
    return {
      offered: !Array.isArray(configured) || hasCustomPresets,
      customPresets: hasCustomPresets ? configured : undefined,
    };
  });

  protected readonly presetsOffered = computed(() => this.state().offered);

  protected setPresetsOffered(change: MatCheckboxChange) {
    const { customPresets } = this.state();
    this.state.set({ offered: change.checked, customPresets });
    this.formControl().setValue(change.checked ? (customPresets ?? null) : []);
  }
}
