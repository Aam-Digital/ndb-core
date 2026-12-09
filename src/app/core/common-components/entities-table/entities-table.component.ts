import {
  AfterContentInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  model,
  OnInit,
  output,
  untracked,
  ViewChild,
} from "@angular/core";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { MatSort, MatSortModule, Sort } from "@angular/material/sort";
import {
  MatColumnDef,
  MatTable,
  MatTableModule,
} from "@angular/material/table";
import { Router } from "@angular/router";
import { EntityFieldLabelComponent } from "../../entity/entity-field-label/entity-field-label.component";
import { EntityFieldViewComponent } from "../../entity/entity-field-view/entity-field-view.component";
import { getEntityRuntimeRoute } from "../../entity/entity-config.service";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import { DataFilter } from "../../filter/filters/filters";
import { restrictToNotArchived } from "../../filter/not-archived-filter";
import { FormDialogService } from "../../form-dialog/form-dialog.service";
import { EntityCreateButtonComponent } from "../entity-create-button/entity-create-button.component";
import {
  ColumnConfig,
  FormFieldConfig,
  toFormFieldConfig,
} from "../entity-form/FormConfig";
import { EntityFormService } from "../entity-form/entity-form.service";
import { EntitySchemaService } from "../../entity/schema/entity-schema.service";
import {
  getEmbeddedFieldLabel,
  resolveEmbeddedField,
} from "../../entity/schema/embedded-schema-field.util";
import { Logging } from "../../logging/logging.service";
import { ListPaginatorComponent } from "./list-paginator/list-paginator.component";
import {
  EntitiesTableSelectionStore,
  isClickableTarget,
} from "./entities-table-selection";
import { EntitiesTableSortStore } from "./entities-table-sort.store";
import { EntitiesTableDataSource } from "#src/app/core/common-components/entities-table/data-source/entities-table-data-source";
import { DynamicComponentDirective } from "../../config/dynamic-components/dynamic-component.directive";
import { HorizontalScrollComponent } from "#src/app/core/common-components/horizontal-scroll/horizontal-scroll.component";

/**
 * A reusable table component for displaying, sorting, filtering, and selecting entities.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-entities-table",
  providers: [EntitiesTableSortStore, EntitiesTableSelectionStore],
  imports: [
    EntityFieldLabelComponent,
    EntityFieldViewComponent,
    ListPaginatorComponent,
    MatCheckboxModule,
    MatProgressBarModule,
    MatSlideToggleModule,
    MatSortModule,
    MatTableModule,
    EntityCreateButtonComponent,
    DynamicComponentDirective,
    HorizontalScrollComponent,
  ],
  templateUrl: "./entities-table.component.html",
  styleUrl: "./entities-table.component.scss",
})
export class EntitiesTableComponent<T extends Entity>
  implements AfterContentInit, OnInit
{
  private readonly formDialog = inject(FormDialogService);
  private readonly router = inject(Router);
  private readonly entityFormService = inject(EntityFormService);
  private readonly schemaService = inject(EntitySchemaService);
  protected readonly sortStore = inject(
    EntitiesTableSortStore,
  ) as EntitiesTableSortStore<T>;
  protected readonly selectionStore = inject(
    EntitiesTableSelectionStore,
  ) as EntitiesTableSelectionStore<T>;

  // --- Inputs ---
  recordsDataSource = input.required<EntitiesTableDataSource<T>>();
  customColumns = input<ColumnConfig[], ColumnConfig[] | undefined>([], {
    transform: (value) => value ?? [],
  });
  columnsToDisplay = input<string[]>();
  entityType = input<EntityConstructor<T>>();
  sortBy = input<Sort>();
  filter = input<DataFilter<T>, DataFilter<T> | undefined>(
    {},
    {
      transform: (value) => value ?? {},
    },
  );
  showEntityColor = input<boolean>(false);
  getBackgroundColor = input<(rec: T) => string>();
  clickMode = input<"popup" | "navigate" | "popup-details" | "none">("popup");
  newRecordFactory = input<() => T>();
  /**
   * Whether to show the button to create a new record in the table header.
   *
   * (Records cannot be edited within the table itself,
   * clicking a row opens it according to the `clickMode` instead.)
   */
  editable = input<boolean>(true);
  selectable = input<boolean>(false);
  /**
   * Whether to offer the "include archived records" toggle.
   *
   * Turn this off for types that have no `inactive` flag, where the toggle
   * would offer a filter that can never match. Such a list should also set
   * `showInactive` so no archived condition is added to its queries.
   */
  showInactiveToggle = input<boolean>(true);

  // --- Outputs & Models ---
  entityClick = output<T>();
  selectedRecords = model<T[]>([]);
  showInactive = model<boolean>(false);

  // --- Internal constants ---
  readonly ACTIONCOLUMN_SELECT = "__select";
  readonly ACTIONCOLUMN_CREATE = "__create";

  // --- Column state ---
  readonly _customColumns = computed<FormFieldConfig[]>(() => {
    const entityType = this.entityType();
    const columns: FormFieldConfig[] = [];
    for (const column of [
      ...this.customColumns(),
      ...this.embeddedColumnIdsToDisplay(),
    ]) {
      try {
        const resolved = entityType
          ? (this.toEmbeddedFieldColumn(column, entityType) ??
            this.entityFormService.extendFormFieldConfig(column, entityType))
          : toFormFieldConfig(column);
        // toFormFieldConfig (used when no entityType is set) never throws, so a
        // malformed column (e.g. null) has to be caught here explicitly instead
        if (!resolved?.id) {
          throw new Error("column has no id");
        }
        columns.push(resolved);
      } catch (err) {
        // an incompletely configured column must not block the rest of the table from rendering
        Logging.error("Could not create table column config for a field", err, {
          column,
          entityType: entityType?.ENTITY_TYPE,
        });
      }
    }
    return columns;
  });
  /** Displayed properties inside embedded fields (e.g. "created.at") that have no column config of their own. */
  private readonly embeddedColumnIdsToDisplay = computed<string[]>(() => {
    const entityType = this.entityType();
    if (!entityType) {
      return [];
    }
    const configuredIds = new Set(
      this.customColumns().map((column) => toFormFieldConfig(column)?.id),
    );
    return (this.columnsToDisplay() ?? []).filter(
      (id) =>
        typeof id === "string" &&
        !configuredIds.has(id) &&
        !!resolveEmbeddedField(this.schemaService, entityType, id),
    );
  });

  /**
   * A column of a property inside an embedded field (e.g. "created.at"),
   * showing that property of the record's embedded entries.
   * Undefined for other columns and for columns that bring their own view component.
   */
  private toEmbeddedFieldColumn(
    column: ColumnConfig,
    entityType: EntityConstructor<T>,
  ): FormFieldConfig | undefined {
    const config = toFormFieldConfig(column);
    const ref =
      typeof config?.id === "string" && !config.viewComponent
        ? resolveEmbeddedField(this.schemaService, entityType, config.id)
        : undefined;
    if (!ref) {
      return undefined;
    }
    const innerField = this.schemaService.addSchemaToFormField(
      { id: ref.innerProp },
      ref.innerSchema,
    );
    return {
      label: getEmbeddedFieldLabel(ref),
      dataType: innerField.dataType,
      ...config,
      viewComponent: "DisplayRelatedEmbeddedField",
      // the entries of an embedded table have no single value to sort by
      noSorting: config.noSorting || ref.isArray,
      additional: { outerProp: ref.outerProp, innerField },
    };
  }

  /** All known columns (entity schema fields plus configured custom columns), used to validate ids and build columnDefs. */
  readonly _allColumns = computed<FormFieldConfig[]>(() => {
    const mappedCustomColumns = this._customColumns();
    const entityType = this.entityType();
    const entityColumns = entityType?.schema
      ? [...entityType.schema.entries()].map(
          ([id, field]) => ({ ...field, id }) as FormFieldConfig,
        )
      : [];
    return [
      ...entityColumns.filter(
        (col) => !mappedCustomColumns.some((custom) => custom.id === col.id),
      ),
      ...mappedCustomColumns,
    ];
  });
  readonly _columnsToDisplay = computed<string[]>(() => {
    let colsToDisplay = this.columnsToDisplay();
    if (!colsToDisplay || colsToDisplay.length === 0) {
      colsToDisplay = this._customColumns()
        .filter((column) => !column.hideFromTable)
        .map((column) => column.id);
    }

    const knownIds = new Set([
      ...this._allColumns().map((c) => c.id),
      // columns defined by the parent through a projected matColumnDef (e.g. the import status column)
      ...this.projectedColumns().map((c) => c.name),
    ]);
    const columns: string[] = [];
    for (const col of colsToDisplay) {
      if (typeof col === "string" && col.startsWith("__")) {
        continue; // reserved ids for the select/create action columns added below
      }
      if (typeof col !== "string" || !knownIds.has(col)) {
        // a dangling or incompletely configured column id must not block the rest of the table from rendering
        Logging.error("Could not display an unknown table column", {
          column: col,
          entityType: this.entityType()?.ENTITY_TYPE,
        });
        continue;
      }
      columns.push(col);
    }

    if (this.selectable()) {
      columns.unshift(this.ACTIONCOLUMN_SELECT);
    }
    if (this.editable()) {
      columns.splice(this.selectable() ? 1 : 0, 0, this.ACTIONCOLUMN_CREATE);
    }
    return columns;
  });
  /** The column whose cells show the prefix of the row options: the first one that holds record data. */
  readonly firstDataColumn = computed(() =>
    this._columnsToDisplay().find(
      (column) =>
        column !== this.ACTIONCOLUMN_SELECT &&
        column !== this.ACTIONCOLUMN_CREATE,
    ),
  );

  /** Whether a record can be selected for bulk actions. */
  readonly isSelectable = (record: T): boolean =>
    this.recordsDataSource().rowOptionsOf(record)?.selectable !== false;

  /** Columns with sorting rules applied (managed by the sort store). */
  readonly _columns = this.sortStore.columns;
  readonly idForSavingPagination = computed(() =>
    this._customColumns()
      .map((column) => column.id)
      .join(""),
  );

  // --- Filtering (stateless derivation) ---
  readonly effectiveFilter = computed<DataFilter<T>>(() => {
    const nextFilter = { ...this.filter() };
    if (this.showInactive()) {
      // the toggle overrides an archived condition that may come from the configured filter
      delete nextFilter["inactive"];
      return nextFilter;
    }
    return restrictToNotArchived(nextFilter);
  });

  // --- Background color ---
  readonly effectiveBackgroundColor = computed<(rec: T) => string>(() => {
    const custom = this.getBackgroundColor();
    const useEntityColor = this.showEntityColor();
    return custom ?? ((rec: T) => (useEntityColor ? rec.getColor() : ""));
  });

  @ViewChild(MatTable, { static: true }) table: MatTable<T>;
  readonly projectedColumns = contentChildren(MatColumnDef);

  @ViewChild(MatSort, { static: false }) set sort(sort: MatSort) {
    this.sortStore.attachSort(sort);
    if (sort) {
      this.recordsDataSource().sort = sort;
    }
  }

  constructor() {
    effect(() => {
      this.recordsDataSource().dataFilter.set(this.effectiveFilter());
    });

    effect(() => {
      this.recordsDataSource().sortValueFns.set(this.sortStore.sortValueFns());
    });
    effect(() => {
      this.recordsDataSource().effectiveSort.set(
        this.sortStore.effectiveSort(),
      );
    });
    effect(() => {
      this.recordsDataSource().dataFilter();
      this.recordsDataSource().filteredRecords();
      if (untracked(this.selectedRecords)?.length > 0) {
        // reset selection if filter or input data changes
        this.selectedRecords.set([]);
      }
    });
    effect(() => {
      // the one place that keeps records out of the selection that cannot be selected,
      // however they got there (a click, a range, the host, or a row the data source has hidden since)
      const selected = this.selectedRecords() ?? [];
      if (!selected.every(this.isSelectable)) {
        this.selectedRecords.set(selected.filter(this.isSelectable));
      }
    });
  }

  ngOnInit() {
    // Connect sort store
    this.sortStore.connect({
      columnsToDisplay: this._columnsToDisplay,
      columns: this._allColumns,
      externalSort: this.sortBy,
    });

    // Connect selection store
    this.selectionStore.connect({
      selectedRecords: this.selectedRecords,
      // read through the input, which may switch to another data source later on
      filteredRows: computed(() => this.recordsDataSource().filteredRecords()),
      currentPageRows: computed(() => this.recordsDataSource().renderedRows()),
      isSelectable: this.isSelectable,
      isInSelectAll: (record) =>
        this.recordsDataSource().rowOptionsOf(record)?.inSelectAll !== false,
    });
  }

  ngAfterContentInit() {
    this.projectedColumns().forEach((columnDef) =>
      this.table.addColumnDef(columnDef),
    );
  }

  onRowClick(record: T, event: MouseEvent) {
    if (isClickableTarget(event.target)) {
      return;
    }
    if (this.selectable()) {
      this.selectionStore.selectRow(
        record,
        !this.selectedRecords()?.includes(record),
      );
      return;
    }
    this.showEntity(record);
    this.entityClick.emit(record);
  }

  onRowMouseDown(event: MouseEvent, record: T) {
    if (!this.selectable()) {
      this.onRowClick(record, event);
      return;
    }

    if (event.shiftKey) {
      // stop the browser from also extending its text selection across the rows,
      // which blocks scrolling until the selection is cleared again
      event.preventDefault();
    }

    if (this.selectionStore.handleSelectableRowMouseDown(event, record)) {
      this.onRowClick(record, event);
    }
  }

  showEntity(entity: T) {
    switch (this.clickMode()) {
      case "popup":
        this.formDialog.openFormPopup(entity, this._customColumns());
        break;
      case "popup-details":
        this.formDialog.openView(entity, "EntityDetails");
        break;
      case "navigate":
        this.router.navigate([
          getEntityRuntimeRoute(entity.getConstructor()),
          entity.isNew ? "new" : entity.getId(true),
        ]);
        break;
    }
  }
}
