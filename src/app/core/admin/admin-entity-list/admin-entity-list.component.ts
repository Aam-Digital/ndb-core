import {
  Component,
  input,
  computed,
  effect,
  inject,
  linkedSignal,
  ChangeDetectionStrategy,
} from "@angular/core";
import { EntityConstructor } from "../../entity/model/entity";
import {
  EntityListConfig,
  GroupConfig,
} from "../../entity-list/EntityListConfig";
import { MatTableModule } from "@angular/material/table";
import { AdminTabsComponent } from "../building-blocks/admin-tabs/admin-tabs.component";
import { AdminTabTemplateDirective } from "../building-blocks/admin-tabs/admin-tab-template.directive";
import { ViewTitleComponent } from "../../common-components/view-title/view-title.component";
import { Logging } from "../../logging/logging.service";
import { AdminListManagerComponent } from "#src/app/core/admin/admin-list-manager/admin-list-manager.component";
import { HintBoxComponent } from "#src/app/core/common-components/hint-box/hint-box.component";
import { DynamicComponentDirective } from "#src/app/core/config/dynamic-components/dynamic-component.directive";
import { DynamicComponentConfig } from "#src/app/core/config/dynamic-components/dynamic-component-config.interface";
import { ADMIN_ENTITY_LIST_SETTINGS } from "./admin-entity-list-settings";
import { ColumnConfig } from "../../common-components/entity-form/FormConfig";
import { EntitySchemaService } from "../../entity/schema/entity-schema.service";
import {
  EmbeddedFieldRef,
  getEmbeddedFieldId,
  getEmbeddedFieldLabel,
  getEmbeddedFieldRefs,
} from "../../entity/schema/embedded-schema-field.util";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";

function isDateOfVisibleInternalField(ref: EmbeddedFieldRef): boolean {
  return (
    ref.outerSchema.isInternalField === "internal-but-visible" &&
    ref.innerSchema.dataType === DateDatatype.dataType
  );
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-admin-entity-list",
  imports: [
    MatTableModule,
    AdminTabsComponent,
    AdminTabTemplateDirective,
    ViewTitleComponent,
    AdminListManagerComponent,
    HintBoxComponent,
    DynamicComponentDirective,
  ],
  templateUrl: "./admin-entity-list.component.html",
  styleUrls: ["./admin-entity-list.component.scss"],
})
export class AdminEntityListComponent {
  private readonly schemaService = inject(EntitySchemaService);
  private readonly settingsComponents =
    inject(ADMIN_ENTITY_LIST_SETTINGS, { optional: true }) ?? [];

  entityConstructor = input.required<EntityConstructor>();
  config = input.required<EntityListConfig>();

  /** further settings provided by feature modules, see {@link ADMIN_ENTITY_LIST_SETTINGS} */
  protected readonly featureSettings = computed<DynamicComponentConfig[]>(
    () => {
      const inputs = {
        entityConstructor: this.entityConstructor(),
        config: this.config(),
      };
      return this.settingsComponents.map((component) => ({
        component,
        config: inputs,
      }));
    },
  );

  filters = linkedSignal(() => (this.config().filters ?? []).map((f) => f.id));

  columnGroups = linkedSignal(() => {
    const configured = this.config().columnGroups;
    return configured
      ? { groups: configured.groups }
      : {
          groups: [
            {
              name: "",
              columns: (this.config().columns ?? []).map((c) =>
                typeof c === "string" ? c : c.id,
              ),
            },
          ],
        };
  });

  private readonly allEmbeddedFieldRefs = computed<EmbeddedFieldRef[]>(() =>
    getEmbeddedFieldRefs(this.schemaService, this.entityConstructor()),
  );

  /**
   * Properties nested inside embedded fields (e.g. "childrenAttendance.participant"),
   * offered as additional filter options - but only for those embedded fields that are
   * themselves currently displayed as a column, mirroring how a custom (non-schema) column
   * is only offered as a filter option once it has been added as a column (see
   * `filterAdditionalFields`).
   * Nested properties that are already configured as filters are always offered, so that
   * they are not silently dropped from the config once their embedded field is no longer
   * displayed as a column.
   * The dates of internal but visible fields (e.g. created, updated) are always offered, whether
   * the field is a column or not.
   */
  private readonly embeddedFilterFields = computed<ColumnConfig[]>(() => {
    const displayedColumnIds = new Set(
      this.columnGroups().groups.flatMap((g) => g.columns),
    );
    const configuredFilterIds = new Set(this.filters());
    return this.allEmbeddedFieldRefs()
      .filter(
        (ref) =>
          displayedColumnIds.has(ref.outerProp) ||
          configuredFilterIds.has(getEmbeddedFieldId(ref)) ||
          isDateOfVisibleInternalField(ref),
      )
      .map((ref) => ({
        id: getEmbeddedFieldId(ref),
        label: getEmbeddedFieldLabel(ref),
      }));
  });

  /**
   * Internal but visible fields (e.g. created, updated) are not offered by the schema
   * (see `EntityFieldsMenuComponent`) but can be added as columns.
   */
  columnAdditionalFields = computed<ColumnConfig[]>(() => [
    ...(this.config().columns ?? []),
    ...Array.from(this.entityConstructor().schema.entries())
      .filter(([, field]) => field.isInternalField === "internal-but-visible")
      .map(([id]) => ({ id })),
  ]);

  filterAdditionalFields = computed<ColumnConfig[]>(() => [
    ...(this.config().columns ?? []),
    ...this.embeddedFilterFields(),
  ]);

  /**
   * Outer fields that hold embedded properties (e.g. "childrenAttendance") - excluded from
   * the filter picker's flat schema-field candidates, since filtering by equality on the raw
   * embedded array/object value doesn't make sense (it falls through to a generic value-list
   * filter that compares whole arrays/objects); only the specific nested properties (offered
   * via `embeddedFilterFields`) are meaningful filters. Not applied to the column picker, where
   * picking the whole embedded field is legitimate (e.g. to display it via `DisplayAttendance`).
   */
  filterExcludedFields = computed<string[]>(() =>
    Array.from(
      new Set(this.allEmbeddedFieldRefs().map((ref) => ref.outerProp)),
    ),
  );

  constructor() {
    // keep the config object updated in-place while using signals for the component
    effect(() => {
      const config = this.config();
      config.entityType ??= this.entityConstructor().ENTITY_TYPE;
      config.filters = this.filters().map(
        (f) => config.filters?.find((ef) => ef.id === f) ?? { id: f },
      );
      config.columnGroups = this.columnGroups();
    });
  }

  updateFilters(filters: string[]) {
    if (!Array.isArray(filters)) {
      Logging.warn(
        "AdminEntityListComponent: updateFilters: filters is not an array",
      );
      filters = [];
    }
    this.filters.set([...filters]);
  }

  updateColumns(columns: string[], group: GroupConfig) {
    if (!Array.isArray(columns)) {
      Logging.warn(
        "AdminEntityListComponent: updateColumns: columns is not an array",
      );
      return;
    }
    this.columnGroups.update((cg) => ({
      ...cg,
      groups: cg.groups.map((g) => (g === group ? { ...g, columns } : g)),
    }));
  }

  newColumnGroupFactory(): GroupConfig {
    return { name: "", columns: [] };
  }

  updateGroups(groups: GroupConfig[]) {
    this.columnGroups.update((cg) => ({ ...cg, groups }));
  }
}
