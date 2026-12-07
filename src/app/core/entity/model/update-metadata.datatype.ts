import { UpdateMetadata } from "./update-metadata";
import { SchemaEmbedDatatype } from "../../basic-datatypes/schema-embed/schema-embed.datatype";
import { Injectable, Injector, inject } from "@angular/core";
import {
  ExportColumnMapping,
  ExportContext,
} from "../default-datatype/default.datatype";
import { EntitySchemaField } from "../schema/entity-schema-field";
import { EntityMapperService } from "../entity-mapper/entity-mapper.service";
import {
  ENTITY_NOT_FOUND_PLACEHOLDER,
  loadReadableEntityName,
} from "../../export/readable-entity-name";

/**
 * Datatype for internally saved meta-data of entity edits.
 */
@Injectable()
export class UpdateMetadataDatatype extends SchemaEmbedDatatype {
  static override dataType = UpdateMetadata.DATA_TYPE;

  override embeddedType = UpdateMetadata;
  override viewComponent = "DisplayUpdateMetadata";

  /** Looked up on demand, as the entity mapper itself depends on the datatypes of the schema. */
  private readonly injector = inject(Injector);

  override defaultSortDirection = "desc" as const;

  /** Sort by the date of the update. */
  override sortValue(value: UpdateMetadata): number | undefined {
    return value?.at?.getTime();
  }

  /** Sort by the date inside the stored object: the database compares whole objects key by key. */
  override getSortDbPath(fieldId: string): string {
    return `${fieldId}.at`;
  }

  /** Exports the user by name instead of by id. */
  override getExportColumns(
    schemaField: EntitySchemaField,
  ): ExportColumnMapping[] {
    return super.getExportColumns(schemaField).map((column) =>
      column.keySuffix === "_by"
        ? {
            ...column,
            resolveValue: (value: UpdateMetadata, _field, context) =>
              this.getUserName(value?.by, context),
          }
        : column,
    );
  }

  /**
   * The name of the user, or their id if the user does not exist anymore.
   * An id without type prefix is the login name of a `User`.
   */
  private async getUserName(
    userId: string | undefined,
    context: ExportContext | undefined,
  ): Promise<string> {
    if (!userId) {
      return "";
    }
    const name = await loadReadableEntityName(
      this.injector.get(EntityMapperService),
      "User",
      userId,
      context?.entityNameCache,
    );
    return name === ENTITY_NOT_FOUND_PLACEHOLDER ? userId : name;
  }
}
