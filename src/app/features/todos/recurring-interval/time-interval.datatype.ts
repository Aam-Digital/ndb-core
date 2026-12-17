import { DefaultDatatype } from "../../../core/entity/default-datatype/default.datatype";

/**
 * Datatype for defining a time interval.
 */
export class TimeIntervalDatatype extends DefaultDatatype {
  static override dataType = "time-interval";
  static override label: string = $localize`:datatype-label:time interval`;

  override viewComponent = "DisplayRecurringInterval";
  override editComponent = "EditRecurringInterval";

  override additionalConfigComponent = "JsonAdditionalConfig";
  override additionalConfigDescription = $localize`The intervals this field offers, as JSON. For example, ${'[{"label": "every 2 weeks", "interval": {"amount": 2, "unit": "week"}}]'}:EXAMPLE_JSON: replaces the default "weekly" and "monthly" options.`;
}
