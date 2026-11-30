import { DatabaseField } from "../database-field.decorator";
import { EntitySchema } from "../schema/entity-schema";

/** The fields of every entity that hold an `UpdateMetadata`: when and by whom it was created and last updated. */
export const METADATA_FIELD_IDS = ["created", "updated"];

/**
 * Object to store metadata about a "revision" of a document including date and author of the change.
 */
export class UpdateMetadata {
  static DATA_TYPE = "update-metadata";
  declare static schema: EntitySchema;

  /** when the update was saved to db */
  @DatabaseField({ label: $localize`Date` }) at: Date;

  /** username who saved the update */
  @DatabaseField({ label: $localize`User` }) by: string;

  constructor(by: string = undefined, at: Date = new Date()) {
    this.by = by;
    this.at = at;
  }
}
