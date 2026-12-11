/*
 *     This file is part of ndb-core.
 *
 *     ndb-core is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     ndb-core is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU General Public License for more details.
 *
 *     You should have received a copy of the GNU General Public License
 *     along with ndb-core.  If not, see <http://www.gnu.org/licenses/>.
 */

import { Entity } from "../../entity/model/entity";
import { MongoQuery } from "@casl/ability";
import { ListFilterComponent } from "../list-filter/list-filter.component";
import { EventEmitter, Type } from "@angular/core";

/**
 * This filter can be used to filter an array of entities.
 * It has to follow the MongoDB Query Syntax {@link https://www.mongodb.com/docs/manual/reference/operator/query/}.
 *
 * The filter is parsed using ucast {@link https://github.com/stalniy/ucast/tree/master/packages/mongo2js}
 */
export type DataFilter<T> = MongoQuery<T> | {};

export const EMPTY_FILTER_OPTION_KEY = "__empty__";

/**
 * Combine the given conditions so that all of them have to be met.
 *
 * Conditions without any content are left out, because an empty object as an `$and` branch makes a
 * database query match no document at all, and `$and` is dropped entirely when it is not needed.
 * Use this instead of merging conditions into one object, which would silently overwrite a key
 * (like `$or`) that more than one of them uses.
 */
export function combineFilterConditions<T>(
  ...conditions: DataFilter<T>[]
): DataFilter<T> {
  const relevant = conditions.filter(
    (condition) => condition && Object.keys(condition).length > 0,
  );

  if (relevant.length === 0) {
    return {};
  }
  if (relevant.length === 1) {
    return relevant[0];
  }

  return { $and: relevant } as DataFilter<T>;
}

/**
 * Prefix of a placeholder in a condition value that stands for the value of a field
 * of the record currently being edited, e.g. `"$current_record.location"`.
 */
export const CURRENT_RECORD_PLACEHOLDER_PREFIX = "$current_record.";

/**
 * Placeholder in a condition value that stands for the profile record of the logged-in user (its id),
 * or followed by `.<fieldId>` for the value of a field of that record, e.g. `"$current_user.projects"`.
 */
export const CURRENT_USER_PLACEHOLDER = "$current_user";

/** where the value of a placeholder comes from: the record being edited, or the logged-in user's profile record */
export type PlaceholderSource = "record" | "user";

/** whether a condition value is a `$current_record.<fieldId>` or `$current_user` placeholder */
export function isConditionPlaceholder(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value.startsWith(CURRENT_RECORD_PLACEHOLDER_PREFIX) ||
      value === CURRENT_USER_PLACEHOLDER ||
      value.startsWith(CURRENT_USER_PLACEHOLDER + "."))
  );
}

/**
 * What a placeholder refers to (without its prefix): the id of a field of the source record
 * (`_id` for the user's profile record itself), or for the current record also a path through a link field
 * to a field of the linked record(s), e.g. `parentAction.locations`.
 */
export function placeholderFieldId(placeholder: string): string {
  if (placeholder === CURRENT_USER_PLACEHOLDER) {
    return "_id";
  }
  return placeholder.startsWith(CURRENT_RECORD_PLACEHOLDER_PREFIX)
    ? placeholder.substring(CURRENT_RECORD_PLACEHOLDER_PREFIX.length)
    : placeholder.substring(CURRENT_USER_PLACEHOLDER.length + 1);
}

/** the placeholder standing for the given field of the source record (see {@link placeholderFieldId}) */
export function createPlaceholder(
  source: PlaceholderSource,
  fieldId: string,
): string {
  if (source === "record") {
    return CURRENT_RECORD_PLACEHOLDER_PREFIX + fieldId;
  }
  return fieldId === "_id"
    ? CURRENT_USER_PLACEHOLDER
    : `${CURRENT_USER_PLACEHOLDER}.${fieldId}`;
}

/** what a placeholder refers to (see {@link placeholderFieldId}) */
export interface PlaceholderReference {
  /** the placeholder itself, e.g. `"$current_record.parentAction.locations"` */
  placeholder: string;
  source: PlaceholderSource;
  /** the field of the source record */
  fieldId: string;
  /**
   * the field of the record(s) linked in that field, if a `$current_record` placeholder goes through a link field
   * (empty for a placeholder ending with the link field and a ".", which refers to no field)
   */
  linkedFieldId?: string;
}

/** what a placeholder refers to, with the path of a `$current_record` placeholder split at the first "." */
export function parsePlaceholder(placeholder: string): PlaceholderReference {
  const path = placeholderFieldId(placeholder);
  if (!placeholder.startsWith(CURRENT_RECORD_PLACEHOLDER_PREFIX)) {
    return { placeholder, source: "user", fieldId: path };
  }
  const separator = path.indexOf(".");
  return separator < 0
    ? { placeholder, source: "record", fieldId: path }
    : {
        placeholder,
        source: "record",
        fieldId: path.substring(0, separator),
        linkedFieldId: path.substring(separator + 1),
      };
}

/** what the placeholders in a condition refer to (optionally only those of one source) */
export function getPlaceholderReferences(
  condition: unknown,
  source?: PlaceholderSource,
): PlaceholderReference[] {
  if (isConditionPlaceholder(condition)) {
    const reference = parsePlaceholder(condition);
    return !source || reference.source === source ? [reference] : [];
  }
  if (condition && typeof condition === "object") {
    return Object.values(condition).flatMap((value) =>
      getPlaceholderReferences(value, source),
    );
  }
  return [];
}

/**
 * The ids of the fields of the current record that the `$current_record.<fieldId>` placeholders in a condition refer to
 * (the link field, if a placeholder refers to a field of a linked record).
 */
export function getCurrentRecordPlaceholderFields(
  condition: unknown,
): string[] {
  return [
    ...new Set(
      getPlaceholderReferences(condition, "record").map(
        ({ fieldId }) => fieldId,
      ),
    ),
  ];
}

export function createEmptyValueFilter<T extends Entity>(
  fieldName: string,
  includeNestedId = false,
  includeEmptyArray = false,
): DataFilter<T> {
  const emptyFilterOptions: DataFilter<T>[] = [
    { [fieldName]: undefined } as DataFilter<T>,
    { [fieldName]: null } as DataFilter<T>,
    { [fieldName]: "" } as DataFilter<T>,
    { [fieldName]: { $exists: false } } as DataFilter<T>,
  ];

  if (includeNestedId) {
    emptyFilterOptions.push(
      { [fieldName + ".id"]: undefined } as DataFilter<T>,
      { [fieldName + ".id"]: null } as DataFilter<T>,
      { [fieldName + ".id"]: "" } as DataFilter<T>,
      { [fieldName + ".id"]: { $exists: false } } as DataFilter<T>,
    );
  }

  if (includeEmptyArray) {
    emptyFilterOptions.push({ [fieldName]: { $size: 0 } } as DataFilter<T>);
  }

  return {
    $or: emptyFilterOptions,
  } as DataFilter<T>;
}

export abstract class Filter<T extends Entity> {
  /**
   * The component used to display filter option to the user.
   */
  component: Type<any> = ListFilterComponent;

  public selectedOptionValues: string[] = [];

  /**
   * Triggered when this filter changes value
   * (e.g. when the user selects a new value in a FilterComponent).
   *
   * This is part of the filter object because dynamic filter components can't expose @Outputs
   */
  selectedOptionChange = new EventEmitter<string[]>();

  protected constructor(
    public name: string,
    public label: string = name,
  ) {}

  clone(changes: Partial<this> = {}): this {
    return Object.assign(
      Object.create(Object.getPrototypeOf(this)),
      this,
      changes,
    );
  }

  abstract getFilter(): DataFilter<T> | undefined;
}

/**
 * Generic configuration for a filter with different selectable {@link FilterSelectionOption} options.
 *
 * This is a reusable format for any kind of dropdown or selection component that offers the user a choice
 * to narrow down a list of data items.
 * As the filter function is provided as part of each {@link FilterSelectionOption}
 * an instance of this FilterSelection class can manage all filter selection logic.
 */
export class SelectableFilter<T extends Entity> extends Filter<T> {
  /**
   * Generate filter options dynamically from the given value to be matched.
   *
   * This is a utility function to make it easier to generate {@link FilterSelectionOption}s for standard cases
   * if you simply want each option to filter items having the given attribute matching different values.
   * If you have more sophisticated filtering needs, use the constructor to set {@link FilterSelectionOption}s that
   * you created yourself.
   *
   * @param valuesToMatchAsOptions An array of values to be matched.
   *        A separate FilterSelectionOption is created for each value with a filter
   *        that is true of a data item's property exactly matches that value.
   * @param attributeName The name of the property of a data item that is compared to the value in the filter function.
   */
  public static generateOptions<T extends Entity>(
    valuesToMatchAsOptions: (string | number)[],
    attributeName: string,
  ): FilterSelectionOption<T>[] {
    let keys = new Set();
    return (
      valuesToMatchAsOptions
        .filter((k) => !!k)
        .map((k) => ({
          key: k.toString(),
          label: k.toString(),
          filter: { [attributeName]: k } as DataFilter<T>,
        }))
        // remove duplicates:
        .filter((value) => !keys.has(value.key) && keys.add(value.key))
    );
  }

  /**
   * Create a FilterSelection with different options to be selected.
   * @param name The name or id describing this filter
   * @param options An array of different filtering variants to chose between
   * @param label The user-friendly label describing this filter-selection
   * (optional, defaults to the name of the selection)
   * @param singleSelectOnly if true, only one option can be selected at a time
   */
  constructor(
    public override name: string,
    public options: FilterSelectionOption<T>[],
    public override label: string = name,
    public singleSelectOnly: boolean = false,
  ) {
    super(name, label);
    this.selectedOptionValues = [];
  }

  /**
   * Get the full filter option by its key.
   * @param key The identifier of the requested option
   */
  getOption(key: string): FilterSelectionOption<T> | undefined {
    return this.options.find((option: FilterSelectionOption<T>): boolean => {
      return option.key === key;
    });
  }

  /**
   * Get the filter query for the given option.
   * If the given key is undefined or invalid, the returned filter matches any elements.
   */
  public getFilter(): DataFilter<T> | undefined {
    const filters: DataFilter<T>[] = this.selectedOptionValues
      .map((value: string) => this.getOption(value))
      .filter((value: FilterSelectionOption<T>) => value !== undefined)
      .map((previousValue: FilterSelectionOption<T>) => {
        return previousValue.filter as DataFilter<T>;
      });

    if (filters.length === 0) {
      return undefined;
    }
    if (filters.length === 1) {
      return filters[0];
    }
    return {
      $or: [...filters],
    } as unknown as DataFilter<T>;
  }
}

/**
 * Represents one specific option to filter data in a certain way.
 * used by {@link SelectableFilter}
 */
export interface FilterSelectionOption<T> {
  /** identifier for this option in the parent FilterSelection instance */
  key: string;

  /** label displayed for this option to the user in the UI */
  label: string;

  /** Optional color */
  color?: string;

  /** Optional marker to highlight invalid values in the UI */
  isInvalid?: boolean;

  /** Optional marker to highlight missing/empty values in the UI */
  isEmpty?: boolean;

  /**
   * The filter query which should be used if this filter is selected
   */
  filter: DataFilter<T>;
}
