import { FormControl, FormGroup } from "@angular/forms";
import { RangeConfig } from "#src/app/core/common-components/entity-form/dynamic-form-validators/range-config";

/** the form controls for the two ends of a range setting */
export type RangeParts<T> = FormGroup<{
  min: FormControl<T | null>;
  max: FormControl<T | null>;
}>;

export function newRangeParts<T>(): RangeParts<T> {
  return new FormGroup({
    min: new FormControl<T | null>(null),
    max: new FormControl<T | null>(null),
  });
}

/** the value of a range rule from its ends, `null` if no end is set (the rule is then switched off) */
export function joinRange<T>(ends: {
  min?: T | null;
  max?: T | null;
}): RangeConfig<T> | null {
  const range: RangeConfig<T> = {
    ...(isSet(ends.min) && { min: ends.min }),
    ...(isSet(ends.max) && { max: ends.max }),
  };
  return Object.keys(range).length > 0 ? range : null;
}

function isSet(value: unknown): boolean {
  return value !== null && value !== undefined && value !== "";
}
