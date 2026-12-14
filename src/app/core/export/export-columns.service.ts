import { Injectable, inject } from "@angular/core";
import {
  ExportColumnConfig,
  normalizeQueryKey,
} from "./data-transformation-service/export-column-config";
import { EntitySchemaService } from "../entity/schema/entity-schema.service";
import { EMBEDDED_FIELD_ID_SEPARATOR } from "../entity/schema/embedded-schema-field.util";
import { FormFieldConfig } from "../common-components/entity-form/FormConfig";
import { buildExportColumnResolvers } from "./export-column-resolvers";

export interface BuildExportColumnsOptions {
  schema: Map<string, any> | undefined;
  visibleColIds: string[];
  availableColumns: Array<string | ExportColumnConfig | FormFieldConfig>;
}

export interface BuildExportColumnsResult {
  allAvailableColumns: ExportColumnConfig[];
  preselectedExportConfig: ExportColumnConfig[];
}

@Injectable({ providedIn: "root" })
export class ExportColumnsService {
  private readonly entitySchemaService = inject(EntitySchemaService);
  /**
   * Build a list of export columns available for selection and which of those
   * should be preselected based on the currently visible list columns.
   *
   * This includes the record's internal id (`_id`), which is never a visible list
   * column and therefore offered for selection but not preselected.
   */
  buildExportColumns(
    opts: BuildExportColumnsOptions,
  ): BuildExportColumnsResult {
    const { schema, visibleColIds, availableColumns } = opts;

    const allAvailableColumns: ExportColumnConfig[] = [];
    // export column config objects keyed by their column id (for label overrides)
    const columnById = new Map<string, ExportColumnConfig>();
    // export columns contributed by each schema field, keyed by field id
    const columnsByField = new Map<
      string,
      { columnId: string; keySuffix: string; preselect: boolean }[]
    >();
    if (schema) {
      const resolvers = buildExportColumnResolvers(
        schema,
        this.entitySchemaService,
      );
      for (const r of resolvers) {
        const keySuffix = r.column.keySuffix ?? "";
        const columnId = r.sourceFieldId + keySuffix;
        const col: ExportColumnConfig = {
          query: `.${columnId}`,
          label: r.column.label,
        };
        if (this.appendUnique(allAvailableColumns, col)) {
          columnById.set(columnId, col);
          const fieldColumns = columnsByField.get(r.sourceFieldId) ?? [];
          fieldColumns.push({
            columnId,
            keySuffix,
            preselect: r.column.preselect ?? true,
          });
          columnsByField.set(r.sourceFieldId, fieldColumns);
        }
      }

      // When a field offers both a raw value and a readable column (e.g. entity
      // references: id + name), distinguish the raw id column in the dialog so
      // users who need the internal id can still select it on demand.
      for (const fieldColumns of columnsByField.values()) {
        const hasReadable = fieldColumns.some(
          (c) => c.keySuffix === "_readable",
        );
        if (!hasReadable) continue;
        const base = fieldColumns.find((c) => c.keySuffix === "");
        const baseCol = base && columnById.get(base.columnId);
        if (baseCol) {
          baseCol.label = `${baseCol.label}${$localize`:export id column suffix: (internal id)`}`;
        }
      }
    }

    // For each visible list column preselect ALL export columns of its
    // underlying field (except those the datatype marks with `preselect: false`),
    // so e.g. an entity field exports both its readable name and its raw id
    // by default (the "usual additional columns" of #4057).
    // The primary column (the human-readable name for entity references, the
    // derived value for virtual display columns such as a `DisplayAge` column,
    // otherwise the raw value) keeps the label shown in the list view so the
    // export header matches what the user sees (e.g. "Age", "School").
    const preselectedKeys = new Set<string>();
    for (const colId of visibleColIds) {
      const { fieldId, isVirtual, keySuffix } = this.resolveUnderlyingField(
        colId,
        schema,
        availableColumns,
      );
      let fieldColumns = columnsByField.get(fieldId);
      if (keySuffix) {
        fieldColumns = fieldColumns?.filter((c) => c.keySuffix === keySuffix);
      }

      // Visible columns that are not part of the schema (e.g. runtime-attached
      // fields like a Child's `schoolId`, populated by a loaderMethod) still
      // need to be offered and exported. Add them as a raw column.
      if (!fieldColumns?.length) {
        const visibleLabel = this.getVisibleLabel(
          colId,
          schema,
          availableColumns,
        );
        const col: ExportColumnConfig = {
          query: `.${colId}`,
          label: visibleLabel,
        };
        if (this.appendUnique(allAvailableColumns, col)) {
          columnById.set(colId, col);
        }
        fieldColumns = [{ columnId: colId, keySuffix: "", preselect: true }];
        columnsByField.set(colId, fieldColumns);
      }

      for (const c of fieldColumns) {
        // the column of a visible property inside an embedded field is preselected even if the datatype marks it otherwise
        if (c.preselect || keySuffix) preselectedKeys.add(c.columnId);
      }

      const base = fieldColumns.find((c) => c.keySuffix === "");
      const readable = fieldColumns.find((c) => c.keySuffix === "_readable");
      const derived = fieldColumns.find((c) => c.keySuffix !== "");

      const primary = isVirtual ? (derived ?? base) : (readable ?? base);
      const visibleLabel = this.getVisibleLabel(
        colId,
        schema,
        availableColumns,
      );
      const col = primary && columnById.get(primary.columnId);
      if (visibleLabel && col) col.label = visibleLabel;
    }

    const preselectedExportConfig = allAvailableColumns.filter((c) =>
      preselectedKeys.has(normalizeQueryKey(c.query)),
    );

    return { allAvailableColumns, preselectedExportConfig };
  }

  /**
   * The label shown for a column in the list view, used so exports match what
   * the user sees. Prefer the column's configured label, fall back to the
   * schema field label.
   */
  private getVisibleLabel(
    colId: string,
    schema: Map<string, any> | undefined,
    availableColumns: Array<string | ExportColumnConfig | FormFieldConfig>,
  ): string | undefined {
    const colConfig = availableColumns.find(
      (c) => this.isFormFieldConfig(c) && c.id === colId,
    );
    if (this.isFormFieldConfig(colConfig) && colConfig.label) {
      return colConfig.label;
    }
    return schema?.get(colId)?.label;
  }

  /**
   * Resolve the schema field a visible list column reads its data from.
   *
   * For most columns this is the column id itself. Virtual display columns
   * (e.g. `DisplayAge`) read from a different field referenced via `additional`,
   * so fall back to that when the column id is not a schema field.
   */
  private resolveUnderlyingField(
    colId: string,
    schema: Map<string, any> | undefined,
    availableColumns: Array<string | ExportColumnConfig | FormFieldConfig>,
  ): { fieldId: string; isVirtual: boolean; keySuffix?: string } {
    if (schema?.has(colId)) return { fieldId: colId, isVirtual: false };

    // a property inside an embedded field (e.g. "created.at") is exported as its own column of that field
    const [outerProp, innerProp] = colId.split(EMBEDDED_FIELD_ID_SEPARATOR, 2);
    if (innerProp && schema?.has(outerProp)) {
      return {
        fieldId: outerProp,
        isVirtual: true,
        keySuffix: `_${innerProp}`,
      };
    }

    const colConfig = availableColumns.find(
      (c) => this.isFormFieldConfig(c) && c.id === colId,
    );
    if (
      this.isFormFieldConfig(colConfig) &&
      typeof colConfig.additional === "string" &&
      schema?.has(colConfig.additional)
    ) {
      return { fieldId: colConfig.additional, isVirtual: true };
    }

    return { fieldId: colId, isVirtual: false };
  }

  private appendUnique(
    list: ExportColumnConfig[],
    col: ExportColumnConfig,
  ): boolean {
    const key = normalizeQueryKey(col.query);
    if (list.some((c) => normalizeQueryKey(c.query) === key)) {
      return false;
    }
    list.push(col);
    return true;
  }

  private isFormFieldConfig(v: unknown): v is FormFieldConfig {
    return typeof v === "object" && v !== null && "id" in v;
  }
}
