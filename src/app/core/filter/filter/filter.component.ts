import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
} from "@angular/core";
import { FilterConfig } from "../../entity-list/EntityListConfig";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import { FilterGeneratorService } from "../filter-generator/filter-generator.service";
import { UrlStateService } from "#src/app/utils/url-state/url-state.service";
import { NgComponentOutlet } from "@angular/common";
import { FilterService } from "../filter.service";
import { DataFilter, Filter } from "../filters/filters";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { MatButtonModule } from "@angular/material/button";
import { MatTooltip } from "@angular/material/tooltip";
import { IconButtonComponent } from "../../common-components/icon-button/icon-button.component";
import { Logging } from "../../logging/logging.service";
import { EntitiesTableDataSource } from "../../common-components/entities-table/data-source/entities-table-data-source";

/**
 * This component can be used to display filters, for example above tables.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-filter",
  templateUrl: "./filter.component.html",
  styleUrls: ["./filter.component.scss"],
  imports: [
    NgComponentOutlet,
    FontAwesomeModule,
    MatButtonModule,
    MatTooltip,
    IconButtonComponent,
  ],
})
export class FilterComponent<T extends Entity = Entity> {
  private filterGenerator = inject(FilterGeneratorService);
  private filterService = inject(FilterService);
  private readonly urlState = inject(UrlStateService);

  /**
   * The filter configuration from the config
   */
  filterConfig = input<FilterConfig[]>([]);
  /**
   * Show only the first {@link visibleFilterCount} filters by default and offer a toggle
   * to reveal the rest, e.g. above desktop lists.
   */
  collapsible = input(false);
  readonly visibleFilterCount = 3;
  readonly additionalFiltersExpanded = signal(false);
  /**
   * The type of entities that will be filtered
   */
  entityType = input<EntityConstructor<T>>();
  /**
   * The list of entities. This is used to detect which options should be available
   */
  entities = input<T[]>([]);
  /**
   * If true, the filter state will be stored in the url and automatically applied on reload or navigation.
   * default `false`.
   */
  useUrlQueryParams = input(false);
  /**
   * If true, only filter options are shown, for which some entities pass the filter.
   * default `false`
   */
  onlyShowRelevantFilterOptions = input(false);
  /**
   * The data source of the filtered table, if any.
   * "Clear" also resets its free-text search.
   */
  dataSource = input<EntitiesTableDataSource<T>>();
  /**
   * The filter query which is build by combining all selected filters.
   * This can be used as two-way-binding or through the `filterObjChange` output.
   */
  filterObj = input<DataFilter<T>>({});
  /**
   * An event emitter that notifies about updates of the filter.
   */
  filterObjChange = output<DataFilter<T>>();

  /**
   * The filter last given as input or reported through `filterObjChange`.
   * Changes are only reported against this, so that removing the last filter is also reported
   * when the parent only listens to `filterObjChange` (and the input stays empty).
   */
  private readonly currentFilter = linkedSignal<DataFilter<T>>(
    () => this.filterObj() ?? {},
  );

  filterSelections = linkedSignal<Filter<T>[]>(
    () => this.generatedFilterSelections.value() ?? [],
  );

  /**
   * How many filters have a selection.
   * Counted from the selections rather than the combined `filterObj`,
   * because the condition of a single filter option can itself use `$and`.
   */
  private readonly activeFilterCount = computed(
    () =>
      this.filterSelections().filter((f) => f.selectedOptionValues?.length > 0)
        .length,
  );

  /**
   * Notifies how many filters have a selection, e.g. to show it where the filters are hidden.
   * The free-text search is not counted.
   */
  activeFilterCountChange = output<number>();

  hasActiveFilters = computed(() => this.activeFilterCount() > 0);

  /** Filters that are always displayed. */
  readonly visibleFilters = computed(() =>
    this.collapsible()
      ? this.filterSelections().slice(0, this.visibleFilterCount)
      : this.filterSelections(),
  );

  /** Filters shown only while the additional filters are expanded. */
  readonly additionalFilters = computed(() =>
    this.collapsible()
      ? this.filterSelections().slice(this.visibleFilterCount)
      : [],
  );

  readonly showAdditionalFiltersToggle = computed(
    () =>
      this.collapsible() &&
      this.filterSelections().length > this.visibleFilterCount,
  );

  toggleAdditionalFilters() {
    this.additionalFiltersExpanded.update((expanded) => !expanded);
  }

  private readonly configuredFilterIds = computed(
    () => new Set((this.filterConfig() ?? []).map((f) => f.id)),
  );

  readonly showClearButton = computed(
    () => this.hasActiveFilters() || !!this.dataSource()?.searchText(),
  );

  private readonly generatedFilterSelections = resource({
    params: () => ({
      filterConfig: this.getEffectiveFilterConfig(),
      entityType: this.entityType(),
      entities: this.entities(),
      onlyShowRelevantFilterOptions: this.onlyShowRelevantFilterOptions(),
    }),
    loader: async ({ params }) => {
      if (!params.entityType) {
        return [];
      }

      // Never let the loader reject: reading `value()` of a resource in error
      // state throws, which would break every effect depending on the filters.
      try {
        return await this.filterGenerator.generate(
          params.filterConfig,
          params.entityType,
          params.entities,
          params.onlyShowRelevantFilterOptions,
        );
      } catch (err) {
        Logging.error("Could not generate filters", err, {
          entityType: params.entityType.ENTITY_TYPE,
        });
        return [];
      }
    },
  });

  constructor() {
    effect(() => {
      const selections = this.filterSelections();
      // Only sync state from the URL for freshly generated selections
      // (initial load or data change). During user interaction the URL
      // trails the state and reading it back would clear the selections
      // of other filters (e.g. their configured defaults).
      const selectionsWithUrlParams =
        selections === this.generatedFilterSelections.value()
          ? this.loadUrlParams(selections)
          : selections;
      this.applyFilterSelections(selectionsWithUrlParams);
    });

    effect((onCleanup) => {
      const subscriptions = this.filterSelections().map((filter) =>
        filter.selectedOptionChange.subscribe((event) =>
          this.filterOptionSelected(filter, event),
        ),
      );
      onCleanup(() =>
        subscriptions.forEach((subscription) => subscription.unsubscribe()),
      );
    });

    effect(() => {
      // while the filters are (re)generated, there are no selections yet
      if (this.generatedFilterSelections.isLoading()) {
        return;
      }
      this.activeFilterCountChange.emit(this.activeFilterCount());
    });
  }

  filterOptionSelected(filter: Filter<T>, selectedOptions: string[]) {
    const updatedSelections = this.updateSelectionsByFilterName(
      filter.name,
      selectedOptions,
    );
    this.applyFilterSelections(updatedSelections);
    if (this.useUrlQueryParams()) {
      // Store all filters, not only the changed one: a filter that is only set by
      // its configured default would otherwise be lost when the list is opened again,
      // because defaults are not applied to a URL with any filter param (see loadUrlParams).
      const filterUrlParams = Object.fromEntries(
        updatedSelections.map((f) => [
          f.name,
          this.toUrlValue(f.selectedOptionValues ?? []),
        ]),
      );
      this.urlState.updateUrlParams(filterUrlParams, false);
    }
  }

  private toUrlValue(selectedOptions: string[]): string {
    return selectedOptions.map((value) => encodeURIComponent(value)).join(",");
  }

  private applyFilterSelections(
    selections: Filter<T>[] = this.filterSelections(),
  ) {
    const previousFilter: string = JSON.stringify(this.currentFilter());

    const newFilter: DataFilter<T> =
      this.filterService.combineFilters<T>(selections);

    if (previousFilter === JSON.stringify(newFilter)) {
      return;
    }

    this.reportFilter(newFilter);
  }

  private reportFilter(filter: DataFilter<T>) {
    this.currentFilter.set(filter);
    this.filterObjChange.emit(filter);
  }

  /**
   * The URL params that belong to the filters of this list:
   * the configured filters and the fields of the entity type (for links e.g. from dashboards).
   * Other URL state (sort, selected tab, ...) uses keys starting with "_", which no custom field id has.
   */
  private getFilterUrlParams(): Record<string, string> {
    const configuredIds = this.configuredFilterIds();
    const schema = this.entityType()?.schema;
    return Object.fromEntries(
      Object.entries(this.urlState.getAllUrlParams()).filter(
        ([key]) => configuredIds.has(key) || schema?.has(key),
      ),
    );
  }

  /**
   * Returns the filter config extended with any URL params that refer to valid entity
   * schema fields but are not already covered by the configured filterConfig.
   * This ensures that navigation links (e.g. from EntityCountDashboard) pre-apply
   * a filter even when the target list view has not explicitly configured that field
   * as a filter UI element.
   */
  private getEffectiveFilterConfig(): FilterConfig[] {
    if (!this.useUrlQueryParams() || !this.entityType()) {
      return this.filterConfig() ?? [];
    }

    const params = this.getFilterUrlParams();
    const configuredIds = this.configuredFilterIds();
    const extraConfigs: FilterConfig[] = Object.keys(params)
      .filter((k) => !configuredIds.has(k))
      .map((k) => ({ id: k }));

    return [...(this.filterConfig() ?? []), ...extraConfigs];
  }

  /**
   * Parse a URL query-param string into the list of selected option values.
   *
   * Multiple selected values are joined by "," in the URL. Each value is
   * encoded with `encodeURIComponent` before being joined (see
   * `filterOptionSelected`), so a "," inside a value itself is escaped and
   * cannot be mistaken for the multi-value separator.
   */
  private parseFilterValue(raw: string): string[] {
    return raw
      .split(",")
      .filter((value) => value !== "")
      .map((value) => decodeURIComponent(value));
  }

  private loadUrlParams(filterSelections: Filter<T>[]): Filter<T>[] {
    if (!this.useUrlQueryParams()) {
      return filterSelections;
    }

    const params = this.getFilterUrlParams();
    const hasUrlParams = Object.keys(params).length > 0;
    let hasChanges = false;

    const updatedSelections = filterSelections.map((filter) => {
      let nextValues: string[] | undefined;

      if (Object.hasOwn(params, filter.name)) {
        nextValues = this.parseFilterValue(params[filter.name]);
      } else if (
        hasUrlParams &&
        (filter.selectedOptionValues?.length ?? 0) > 0
      ) {
        nextValues = [];
      }

      if (nextValues === undefined) {
        return filter;
      }

      if (
        JSON.stringify(filter.selectedOptionValues ?? []) !==
        JSON.stringify(nextValues)
      ) {
        hasChanges = true;
        return Object.assign(
          Object.create(Object.getPrototypeOf(filter)),
          filter,
          { selectedOptionValues: nextValues },
        );
      }

      return filter;
    });

    if (hasChanges) {
      this.filterSelections.set(updatedSelections);
      return updatedSelections;
    }

    return filterSelections;
  }

  clearAllFilters() {
    const updatedSelections = this.filterSelections().map((filter) =>
      Object.assign(Object.create(Object.getPrototypeOf(filter)), filter, {
        selectedOptionValues: [],
      }),
    );

    this.filterSelections.set(updatedSelections);

    updatedSelections.forEach((filter) => {
      filter.selectedOptionChange.emit(filter.selectedOptionValues ?? []);
    });

    this.reportFilter({});
    this.dataSource()?.searchText.set("");

    if (this.useUrlQueryParams()) {
      const filterKeys = this.filterSelections().map((f) => f.name);
      this.urlState.removeUrlParams(filterKeys, false);
    }
  }

  private updateSelectionsByFilterName(
    filterName: string,
    selectedOptions: string[],
  ): Filter<T>[] {
    const updatedSelections = this.filterSelections().map((currentFilter) =>
      currentFilter.name === filterName
        ? Object.assign(
            Object.create(Object.getPrototypeOf(currentFilter)),
            currentFilter,
            { selectedOptionValues: selectedOptions },
          )
        : currentFilter,
    );

    this.filterSelections.set(updatedSelections);
    return updatedSelections;
  }
}
