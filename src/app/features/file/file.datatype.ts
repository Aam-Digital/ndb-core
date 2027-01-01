import { StringDatatype } from "../../core/basic-datatypes/string/string.datatype";
import { Injectable } from "@angular/core";
import { EntitySchemaField } from "../../core/entity/schema/entity-schema-field";
import { EntitySchemaService } from "../../core/entity/schema/entity-schema.service";

/**
 * Datatype for saving a file on an entity property.
 *
 * The name of the file is saved on the property while the file itself is stored in another database.
 *
 * Usage in code:
 * ```javascript
 * @DatabaseProperty({ dataType: "file", label: "My label"}) myFileProperty: string;
 * ```
 * Usage in config:
 * ```json
 * {
 *   "name": "myFileProperty",
 *   "schema": {
 *     "dataType": "file",
 *     "label": "My label"
 *   }
 * }
 * ```
 */
@Injectable()
export class FileDatatype extends StringDatatype {
  static override dataType = "file";
  static override label: string = $localize`:datatype-label:file attachment`;

  override viewComponent = "ViewFile";
  override editComponent = "EditFile";

  override additionalConfigComponent = "JsonAdditionalConfig";
  override additionalConfigDescription = $localize`Advanced settings for this field as JSON. For example, ${'{"acceptedFileTypes": ".pdf,.docx"}'}:EXAMPLE_JSON: lets users upload only those file types (any file is allowed by default).`;

  override async anonymize(
    value: string,
    schemaField: EntitySchemaField,
    parent: any,
  ): Promise<any> {
    // accessing the id of the entity property seems difficult here
    // file anonymization requires the FileService to actively delete - not supporting partial anonymization for now
    // --> see EntityRemoveService for full anonymization, removing files
    throw new Error(
      "'retain-anonymized' is not implemented for 'file' datatype",
    );
  }
}

/**
 * Whether values of the given datatype are stored as file attachments.
 *
 * Resolved through the datatype instance rather than comparing the name to
 * `FileDatatype.dataType`, so that datatypes extending it (like "photo") are covered too.
 */
export function isFileDatatype(
  schemaService: EntitySchemaService,
  dataType: string | undefined,
): boolean {
  return (
    !!dataType &&
    schemaService.getDatatypeOrDefault(dataType) instanceof FileDatatype
  );
}

/**
 * (Optional) "additional" object to configure details of a "file" datatype / form field.
 */
export interface FileFieldConfig {
  /**
   * The accepted file types for file selection dialog.
   * If not defined, allows any file.
   */
  acceptedFileTypes?: string;

  /**
   * The maxSize to which the image will be automatically resized before upload.
   */
  imageCompression?: number;
}
