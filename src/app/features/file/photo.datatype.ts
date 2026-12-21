import { Injectable } from "@angular/core";
import { FileDatatype } from "./file.datatype";

/** Datatype for saving a photo on an entity property.*/
@Injectable()
export class PhotoDatatype extends FileDatatype {
  static override dataType = "photo";
  static override label: string = $localize`:datatype-label:profile photo`;

  override editComponent = "EditPhoto";

  override additionalConfigComponent = "JsonAdditionalConfig";
  override additionalConfigDescription = $localize`Advanced settings for this field as JSON. For example, ${'{"imageCompression": 1000}'}:EXAMPLE_JSON: resizes uploaded images to at most 1000 pixels before storing them (480 by default).`;
}
