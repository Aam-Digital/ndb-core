import { UpdateMetadata } from "./update-metadata";
import { SchemaEmbedDatatype } from "../../basic-datatypes/schema-embed/schema-embed.datatype";
import { Injectable } from "@angular/core";

/**
 * Datatype for internally saved meta-data of entity edits.
 */
@Injectable()
export class UpdateMetadataDatatype extends SchemaEmbedDatatype {
  static override dataType = UpdateMetadata.DATA_TYPE;

  override embeddedType = UpdateMetadata;
  override viewComponent = "DisplayUpdateMetadata";

  /** Sort by the date of the update. */
  override sortValue(value: UpdateMetadata): number | undefined {
    return value?.at?.getTime();
  }
}
