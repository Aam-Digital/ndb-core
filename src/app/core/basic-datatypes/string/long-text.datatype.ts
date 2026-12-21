import { Injectable } from "@angular/core";
import { StringDatatype } from "./string.datatype";

/**
 * Datatype for multi-line string fields.
 */
@Injectable()
export class LongTextDatatype extends StringDatatype {
  static override dataType = "long-text";
  static override label: string = $localize`:datatype-label:text (long)`;

  override viewComponent = "DisplayLongText";
  override editComponent = "EditLongText";

  override additionalConfigComponent = "JsonAdditionalConfig";
  override additionalConfigDescription = $localize`Advanced settings for this field as JSON. For example, ${'{"rows": 10, "maxRows": 30}'}:EXAMPLE_JSON: makes the text box in forms at least 10 lines high (instead of 4), growing with its text up to 30 lines (instead of 20).`;
}
