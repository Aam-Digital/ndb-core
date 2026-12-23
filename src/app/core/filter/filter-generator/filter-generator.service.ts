import { inject, Injectable } from "@angular/core";
import {
  createEmptyValueFilter,
  DataFilter,
  EMPTY_FILTER_OPTION_KEY,
  Filter,
  FilterSelectionOption,
  SelectableFilter,
} from "../filters/filters";
import {
  BooleanFilterConfig,
  DateRangeFilterConfig,
  FilterConfig,
  PrebuiltFilterConfig,
} from "../../entity-list/EntityListConfig";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { EntityRegistry } from "../../entity/database-entity.decorator";
import { ConfigurableEnumService } from "../../basic-datatypes/configurable-enum/configurable-enum.service";
import { enumIdOf } from "../../basic-datatypes/configurable-enum/configurable-enum.types";
import { FilterService } from "../filter.service";
import { defaultDateFilters } from "../../basic-datatypes/date/date-range-filter/date-range-filter-panel/date-range-filter-panel.component";
import { EntitySchemaService } from "../../entity/schema/entity-schema.service";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { DateDatatype } from "../../basic-datatypes/date/date.datatype";
import { DateRangeDatatype } from "../../basic-datatypes/date-range/date-range.datatype";
import { StringDatatype } from "../../basic-datatypes/string/string.datatype";
import { LongTextDatatype } from "../../basic-datatypes/string/long-text.datatype";
import { DateFilter } from "../filters/dateFilter";
import { StringFilter } from "../filters/stringFilter";
import { TranslatableTextFilter } from "../filters/translatableTextFilter";
import { BooleanFilter } from "../filters/booleanFilter";
import {
  buildEnumValueFilter,
  ConfigurableEnumFilter,
} from "../filters/configurableEnumFilter";
import { EntityFilter } from "../filters/entityFilter";
import { EntityDatatype } from "../../basic-datatypes/entity/entity.datatype";
import { DynamicPlaceholderValueService } from "app/core/default-values/x-dynamic-placeholder/dynamic-placeholder-value.service";
import { todoDueStatusFilter } from "../../../features/todos/add-default-todo-views";
import { EmailDatatype } from "../../basic-datatypes/string/email.datatype";
import { UrlDatatype } from "../../basic-datatypes/string/url.datatype";
import { TranslatableTextDatatype } from "../../config/translatable-text.datatype";
import { asArray } from "app/utils/asArray";
import {
  EmbeddedFieldRef,
  getEmbeddedFieldLabel,
  resolveEmbeddedField,
} from "../../entity/schema/embedded-schema-field.util";
import {
  conditionOnEmbeddedField,
  emptyValueFilterOfEmbeddedField,
} from "../embedded-field-filter";

@Injectable({
  providedIn: "root",
})
export class FilterGeneratorService {
  private enumService = inject(ConfigurableEnumService);
  private entities = inject(EntityRegistry);
  private entityMapperService = inject(EntityMapperService);
  private filterService = inject(FilterService);
  private schemaService = inject(EntitySchemaService);
  private placeholderService = inject(DynamicPlaceholderValueService);

  /**
   *
   * @param filterConfigs
   * @param entityConstructor
   * @param data
   * @param onlyShowUsedOptions (Optional) whether to remove those filter options for selection that are not present in the data
   */
  async generate<T extends Entity>(
    filterConfigs: FilterConfig[],
    entityConstructor: EntityConstructor<T>,
    data: T[],
    onlyShowUsedOptions = false,
  ): Promise<Filter<T>[]> {
    const filters: Filter<T>[] = [];
    for (let filterConfig of filterConfigs) {
      const embedded = resolveEmbeddedField(
        this.schemaService,
        entityConstructor,
        filterConfig.id,
      );
      const schema =
        embedded?.innerSchema ??
        entityConstructor.schema.get(filterConfig.id) ??
        {};
      let filter: Filter<T>;
      const label =
        filterConfig.label ??
        (embedded
          ? getEmbeddedFieldLabel(embedded)
          : (schema.labelShort ?? schema.label));
      const type = filterConfig.type ?? schema.dataType;
      if (type == "configurable-enum") {
        // Add invalid and empty options
        const enumValues =
          this.enumService.getEnumValues(enumIdOf(schema.additional)) || [];
        const validIds = new Set(enumValues.map((ev) => ev.id));
        // Get all unique values from data for this field (by id if object, or value)
        // Handle both single values and arrays (for isArray / multi-select fields)
        const extractId = (value: any) =>
          value && typeof value === "object" && "id" in value
            ? value.id
            : value;

        const dataValues = [
          ...new Set(
            (data ?? []).flatMap((e) =>
              this.getFieldValues(e, filterConfig.id, embedded).map(extractId),
            ),
          ),
        ];

        // Find invalid options (not in enum)
        const invalidOptions = dataValues
          .filter(
            (v) =>
              v !== undefined && v !== null && v !== "" && !validIds.has(v),
          )
          .map((invalidId) => ({
            key: `invalid:${invalidId}`,
            label: $localize`:filter option:[Invalid: ${invalidId}]`,
            isInvalid: true,
            filter: buildEnumValueFilter<T>(filterConfig.id, invalidId),
          }));

        const enumFilter = new ConfigurableEnumFilter(
          filterConfig.id,
          label,
          enumValues,
          filterConfig.singleSelectOnly,
          invalidOptions,
        );
        filter = enumFilter;
        const isArrayField = !embedded && schema.isArray === true;
        enumFilter.options.unshift(
          this.createEmptyOption(filterConfig.id, true, isArrayField, embedded),
        );
      } else if (type == "boolean") {
        filter = new BooleanFilter(
          filterConfig.id,
          label,
          filterConfig as BooleanFilterConfig,
        );
      } else if (type == "prebuilt") {
        filterConfig = this.loadPrebuiltFilter(
          filterConfig as PrebuiltFilterConfig<T>,
        );
        filter = new SelectableFilter(
          filterConfig.id,
          (filterConfig as PrebuiltFilterConfig<T>).options,
          filterConfig.label ?? label,
          filterConfig.singleSelectOnly,
        );
      } else if (this.getDateDatatype(type)) {
        filter = new DateFilter(
          filterConfig.id,
          label,
          (filterConfig as DateRangeFilterConfig).options ?? defaultDateFilters,
          this.getDateDatatype(type) instanceof DateRangeDatatype,
        );
      } else if (type === TranslatableTextDatatype.dataType) {
        filter = new TranslatableTextFilter(filterConfig.id, label);
      } else if (this.isFreeTextField(type, schema)) {
        filter = new StringFilter(filterConfig.id, label);
      } else if (
        // type: entity reference (a field can allow referencing several entity types at once,
        // in which case `additional` is an array rather than a single type name, or any type, naming none)
        type === EntityDatatype.dataType ||
        this.entities.has(filterConfig.type) ||
        asArray(schema.additional).some((t) => this.entities.has(t))
      ) {
        const entityTypes = filterConfig.type
          ? [filterConfig.type]
          : asArray(schema.additional).filter((t) => this.entities.has(t));
        const filterEntities = (
          await Promise.all(
            entityTypes.map((t) => this.entityMapperService.loadType(t)),
          )
        ).flat();
        const otherLinks = await this.loadOtherLinks(
          filterEntities,
          entityTypes,
          data,
          filterConfig.id,
          embedded,
        );
        const entityFilter = new EntityFilter(
          filterConfig.id,
          label,
          [...filterEntities, ...otherLinks.records],
          otherLinks.unknownIds,
        );
        filter = entityFilter;
        const isArrayField = !embedded && schema.isArray === true;
        entityFilter.options.unshift(
          this.createEmptyOption(
            filterConfig.id,
            false,
            isArrayField,
            embedded,
          ),
        );
      } else {
        const options = embedded
          ? [
              ...new Set(
                (data ?? []).flatMap((e) =>
                  this.getEmbeddedFieldValues(e, embedded),
                ),
              ),
            ]
          : [...new Set(data.map((c) => c[filterConfig.id]))];
        const fSO: FilterSelectionOption<T>[] =
          SelectableFilter.generateOptions(options, filterConfig.id);
        const isArrayField = !embedded && schema.isArray === true;
        fSO.unshift(
          this.createEmptyOption(
            filterConfig.id,
            false,
            isArrayField,
            embedded,
          ),
        );

        filter = new SelectableFilter<T>(filterConfig.id, fSO, label);
      }

      if (embedded) {
        this.wrapFilterForEmbeddedField(filter, filterConfig.id, embedded);
      }

      if (filterConfig.hasOwnProperty("default")) {
        let defaultVal = this.placeholderService.getPlaceholderValue(
          filterConfig.default,
        );
        if (defaultVal) {
          let defaultString = defaultVal.toString();
          filter.selectedOptionValues = [defaultString];
        } else {
          filter.selectedOptionValues = [filterConfig.default];
        }
      }

      if (filter instanceof SelectableFilter) {
        if (onlyShowUsedOptions) {
          filter.options = filter.options.filter((option) =>
            data.some(this.filterService.getFilterPredicate(option.filter)),
          );
        }
        // Filters should only be added, if they have more than one (the default) option
        if (filter.options?.length <= 1) {
          continue;
        }
      }
      filters.push(filter);
    }
    return filters;
  }

  private createEmptyOption<T extends Entity>(
    fieldName: string,
    includeNestedId = false,
    includeEmptyArray = false,
    embedded?: EmbeddedFieldRef,
  ): FilterSelectionOption<T> {
    const filter: DataFilter<T> = embedded
      ? emptyValueFilterOfEmbeddedField<T>(embedded, includeNestedId)
      : createEmptyValueFilter(fieldName, includeNestedId, includeEmptyArray);

    return {
      key: EMPTY_FILTER_OPTION_KEY,
      label: $localize`:filter option:not defined`,
      isEmpty: true,
      filter,
    };
  }

  /** The datatype if it holds a date or a period (start and end date), which are filtered by dates. */
  private getDateDatatype(
    type: string,
  ): DateDatatype | DateRangeDatatype | undefined {
    const datatype = this.schemaService.getDatatypeOrDefault(type, true);
    return datatype instanceof DateDatatype ||
      datatype instanceof DateRangeDatatype
      ? datatype
      : undefined;
  }

  /**
   * Adapt the filter built for a property nested inside an embedded field
   * (built as if `filterId` were a normal, flat field) so that its query actually matches
   * against the outer, embedding field - see {@link conditionOnEmbeddedField}.
   *
   * This works generically for any {@link Filter} produced by {@link generate}, regardless of its
   * concrete type: for a {@link SelectableFilter} (and its subclasses), each option's query is
   * adapted; for any other filter type, its `getFilter()` is wrapped to adapt its result.
   */
  private wrapFilterForEmbeddedField<T extends Entity>(
    filter: Filter<T>,
    filterId: string,
    embedded: EmbeddedFieldRef,
  ): void {
    const rewrap = (query: DataFilter<T> | undefined) =>
      conditionOnEmbeddedField(query, filterId, embedded);

    if (filter instanceof SelectableFilter) {
      // the empty/"not defined" option is already built directly against the embedded
      // field by createEmptyOption and must not be wrapped again
      filter.options = filter.options.map((option) =>
        option.key === EMPTY_FILTER_OPTION_KEY
          ? option
          : { ...option, filter: rewrap(option.filter) },
      );
    } else {
      const originalGetFilter = filter.getFilter;
      // e.g. "no date defined" of a date filter, which has to match like the empty option of the other filters
      const emptyFilter = this.createEmptyOption<T>(
        filterId,
        false,
        false,
        embedded,
      ).filter;
      // reads the filter it is called on (not the one wrapped here), as the filter component copies a filter on each change
      filter.getFilter = function (this: Filter<T>) {
        return this.selectedOptionValues[0] === EMPTY_FILTER_OPTION_KEY
          ? emptyFilter
          : rewrap(originalGetFilter.call(this));
      };
    }
  }

  /**
   * Extract the values of a property nested inside an embedded field from a single entity
   * (e.g. the "participant" of every entry of a Note's "childrenAttendance").
   */
  private getEmbeddedFieldValues<T extends Entity>(
    entity: T,
    embedded: EmbeddedFieldRef,
  ): any[] {
    const rawValue = entity?.[embedded.outerProp];
    const items = embedded.isArray
      ? Array.isArray(rawValue)
        ? rawValue
        : []
      : [rawValue];
    return items.map((item) => item?.[embedded.innerProp]);
  }

  /**
   * The links in the data that point to none of the offered records, so that a filter can offer them as well:
   * records of other types than the field allows (e.g. any account type in `created.by`), loaded to show their name,
   * and ids no record is loaded for (e.g. `PublicForm:…`, or a deleted record), shown as they are.
   */
  private async loadOtherLinks<T extends Entity>(
    offeredRecords: Entity[],
    offeredTypes: string[],
    data: T[],
    fieldId: string,
    embedded?: EmbeddedFieldRef,
  ): Promise<{ records: Entity[]; unknownIds: string[] }> {
    const offeredIds = new Set(offeredRecords.map((record) => record.getId()));
    const otherIds = [
      ...new Set(
        (data ?? []).flatMap((e) => this.getFieldValues(e, fieldId, embedded)),
      ),
    ].filter(
      (id): id is string =>
        typeof id === "string" && id !== "" && !offeredIds.has(id),
    );
    const records = await Promise.all(
      otherIds.map((id) => this.loadRecordOfOtherType(id, offeredTypes)),
    );
    return {
      records: records.filter((record) => !!record),
      unknownIds: otherIds.filter((_, i) => !records[i]),
    };
  }

  /** The record with the id, if it is of an existing type other than the already loaded ones. */
  private async loadRecordOfOtherType(
    id: string,
    loadedTypes: string[],
  ): Promise<Entity | undefined> {
    const type = Entity.extractTypeFromId(id);
    if (!this.entities.has(type) || loadedTypes.includes(type)) {
      return undefined;
    }
    // a record that cannot be loaded is still offered, by its id
    return this.entityMapperService.load(type, id).catch(() => undefined);
  }

  /**
   * The single values of a field (flat or nested inside an embedded field) of one entity,
   * flattening the values of multi-value (`isArray`) fields.
   */
  private getFieldValues<T extends Entity>(
    entity: T,
    fieldId: string,
    embedded?: EmbeddedFieldRef,
  ): unknown[] {
    const values = embedded
      ? this.getEmbeddedFieldValues(entity, embedded)
      : [entity?.[fieldId]];
    return values.flatMap((value) => asArray(value));
  }

  /**
   * Whether the field is a free-text field that should be filtered
   * with a text-search input (see {@link StringFilter}):
   * dataType "string" or "long-text", edited with a plain text edit component.
   */
  private isFreeTextField(type: string, schema: EntitySchemaField): boolean {
    const stringDataTypes = [
      StringDatatype,
      LongTextDatatype,
      EmailDatatype,
      UrlDatatype,
    ];

    const editComponent =
      schema.editComponent ??
      this.schemaService.getDatatypeOrDefault(type)?.editComponent;

    return (
      stringDataTypes.some((dt) => dt.dataType === type) &&
      stringDataTypes.some(
        (dt) =>
          this.schemaService.getDatatypeOrDefault(dt.dataType).editComponent ===
          editComponent,
      )
    );
  }

  /**
   * Load additional filter details from a repository of prebuilt configs,
   * if available.
   * If no information is available, the filterConfig is returned as is.
   * @param filterConfig Filter to load or extend
   * @private
   */
  private loadPrebuiltFilter<T>(
    filterConfig: PrebuiltFilterConfig<T>,
  ): PrebuiltFilterConfig<T> {
    switch (filterConfig.id) {
      case todoDueStatusFilter.id:
        return {
          ...todoDueStatusFilter,
          ...filterConfig,
        };
      default:
        return filterConfig;
    }
  }
}
