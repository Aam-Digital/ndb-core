# Entities Table

`EntitiesTableComponent` (`app-entities-table`) shows records of one entity
type as a table: sortable columns, filters, paging, bulk selection and the
"include archived records" toggle.
Each row is the record (entity) itself; clicking a row opens it according to
the `clickMode`.
It is used by the entity list (`EntityListComponent`), the related-records
sections on details pages and several feature components.

## Key files

- `entities-table.component.ts`: the table: columns, filter input, row click,
  row options
- `entities-table-sort.store.ts`: sort state, default sort (direction from the
  datatype's `defaultSortDirection`) and its URL params (`_sortBy`, `_sortOrder`)
- `entities-table-selection.ts`: bulk selection: checkbox, "select all",
  Shift-click ranges
- `data-source/entities-table-data-source.ts`: abstract base of all data
  sources, with the extension points described below
- `data-source/in-memory-data-source.ts`: loads all records and filters, sorts
  and pages them in memory; free-text search
- `data-source/paginated-data-source.ts`: loads one page at a time from the
  database (online-only sessions), sorted in the database by the datatype's
  `getSortDbPath`
- `data-source/data-source-registry.ts`: `DataSourceRegistry`: the data
  sources a config can name
- `data-source/data-source-resolver.ts`: `resolveDataSource()`: picks the data
  source for a list (config, session type, loader)
- `free-text-filter/`: the "Filter" field, the toolbar control of the
  in-memory data source
- `list-paginator/`: the paginator, remembering the page size per user

## Data sources

The table gets its records from a data source (a `MatTableDataSource`),
passed in as `recordsDataSource`.
Hosts usually create it with
`resolveDataSource(injector, dataSource, loaderMethod, entityType)`:

- an explicit `dataSource` of the list or section config wins (a name in the
  `DataSourceRegistry`);
- otherwise `"paginated"` in online-only sessions, `"in-memory"` for loaders
  that do not page and for small internal types with translated texts, or
  `environment.default_data_source`;
- `PaginatedDataSource`, which pages on the server, falls back to
  `InMemoryDataSource` outside of online-only sessions, because the local
  database cannot page.
  So does a data source of a feature module that extends it: the list then
  shows the records without the feature's extras.

The records a data source holds:

- `allRecords`: all loaded records (only filled by in-memory data sources);
- `filteredRecords`: the records passing the filters, across all pages (the
  input data of the table); `PaginatedDataSource` only holds the pages loaded
  so far, `getAllData()` loads all of them;
- `renderedRows`: the rows currently rendered: filtered, sorted and reduced to
  the current page.

Sorting depends on the data source: `InMemoryDataSource` sorts with the
`sortValueFns` of the table (the `sortValue` of each datatype), while
`PaginatedDataSource` lets the database sort by the property that the datatype's
`getSortDbPath` names, because `sortValue` is not available there.
A list that is not sorted explicitly starts with its first sortable column, in
the direction of the datatype's `defaultSortDirection` (descending for dates).
See [basic-datatypes](../../basic-datatypes/README.md#customizing-how-values-are-sorted-in-tables).

The host sets `loadRecordConfig` to let the data source load and live-update
the records itself, or sets `allRecords` directly for records it loads on its
own.
The table keeps the signals `dataFilter` (the filters), `effectiveSort` (the
sorted column and direction) and `sortValueFns` (how each column sorts) of the
data source up to date.

## Extension points for feature modules

Feature modules can extend lists without feature-specific code in core:
they subclass a data source, override the hooks below and register it.
All hooks have defaults, so existing data sources do not need to set them.

- `config` (default `{}`): options of the data source from the list or
  section config (see below)
- `usesPagination` (default `true`): signal; `false`: the table shows all rows
  and no paginator (may change at any time); not for data sources built on
  `PaginatedDataSource`, which load no records without a paginator
- `rowOptionsOf(record)` (default: none): optional extras for the row of a
  record (see below)
- `toolbarControls` (default `[]`): `DynamicComponentConfig`s that a host
  shows in the list's filter row, in this order
- `searchText` (default `""`): free-text search; only data sources that apply
  it offer a toolbar control to enter it
- `getFilterPredicate()` (default: the filter service; `InMemoryDataSource`
  only): whether a record passes the filter, e.g. to reinterpret it

The `RowOptions` of a row can have:

- `prefix`: a component (`DynamicComponentConfig`) shown before the content of
  the first data cell, i.e. the first displayed column that is neither the
  select column nor the "+" column (a column projected into the table by its
  host does not show it).
  The prefix is a flex item next to the cell's content, in a flex row filling
  the whole cell: with `align-self: stretch` it spans the full height of the
  row and may draw over the row divider (e.g. lines connecting rows);
- `suffix`: a component shown after the content of the first data cell, in the
  same flex row (e.g. a count next to a title);
- `cssClass`: an extra CSS class for the row;
- `selectable: false`: the row cannot be selected for bulk actions
  (disabled checkbox, skipped by "select all" and Shift-click ranges);
- `inSelectAll: false`: "select all" skips the row, but the user can select it,
  and a selection made before keeps it (e.g. a row the data source hides for now).

The selection never holds a record that is not selectable: one effect of the
table removes it, however it got there (Shift-click range, the host, or row
options that changed since), so a bulk action never applies to it.

Row options are state of one table, so the data source provides them rather
than the records (the same record object can be shown in several tables).
The table calls `rowOptionsOf()` for every rendered row whenever it checks the
row, so keep it a quick lookup and read the options from signals, so that the
rows update when they change: e.g. a `computed` map by `entity.getId()`.
Look them up by id rather than by record object, because a live update
replaces the record object and the row should keep its options until the data
source has computed new ones.
Keep the `prefix`, `suffix` and `toolbarControls` config objects stable (e.g.
create them once in a `computed`): `appDynamicComponent` reloads the component
whenever it gets a new config object.

The entity list shows the `toolbarControls` in its filter row (on desktop and
mobile); sections on details pages do not.
A toolbar control receives the data source through its `config`, e.g.
`{ component: "FreeTextFilter", config: { dataSource: this } }`,
and its component has to be registered in the `ComponentRegistry`.

Register the data source in the feature module, then configure lists to use it
by name:

```typescript
export class MyFeatureModule {
  constructor() {
    inject(DataSourceRegistry).add("my-feature", MyFeatureDataSource);
  }
}
```

```json
{
  "component": "EntityList",
  "config": { "entityType": "Child", "dataSource": "my-feature" }
}
```

A data source that needs options gets them from the same entry, as `config`
next to its `name`.
`resolveDataSource` sets them as the data source's `config` signal:

```json
"dataSource": { "name": "my-feature", "config": { "someOption": ["a", "b"] } }
```

This keeps options of feature data sources out of the inputs of the core list
and section components.
To let admins set these options in the admin editor of a list view, a feature
module provides a settings component through `ADMIN_ENTITY_LIST_SETTINGS`
(`src/app/core/admin/admin-entity-list/admin-entity-list-settings.ts`).

## State in the URL

The entity list keeps its filters, sort and column-group tab in the URL query
params, so that reloading or going back restores the view.
All of this goes through `UrlStateService` (`src/app/utils/url-state/`).
The service does not know what a param means; each owner reads and writes its
own keys, and a naming rule keeps them apart:

- Filters use the id of the filter, usually a field id
  (e.g. `?status=active`). Links into a list, e.g. from a dashboard widget,
  use the same keys. `FilterComponent` only reads the params of its configured
  filters and of fields of the entity type. A URL with any filter param does
  not apply the configured default values, so when the user changes a filter,
  `FilterComponent` stores all active filters, including those set by a default.
- All other view state uses keys starting with `_`: the sort store `_sortBy`
  and `_sortOrder`, `FreeTextFilterComponent` the search text (`_search`,
  read only when the list opens), `TabStateMemoDirective` its tab key (`_tabIndex` by
  default). Custom field ids cannot start with `_` (the admin UI does not
  allow it, and CouchDB reserves such top-level properties), so these keys
  never collide with a filter. Only the built-in `_id` and `_rev` start with
  `_`: do not use these as keys of view state.

A new kind of URL state (e.g. of a feature data source) must use a key with the
`_` prefix as well.

Most owners write on a single user action (a click, a selection) with
`updateUrlParams`. A value that changes continuously, like the search text,
uses `syncUrlParam`: it writes once the value stops changing, or right away when
the user leaves the page. In that case it writes into the page's history entry
instead of starting a router navigation, which would cancel the one to the next
page (e.g. a record opened right after typing).

After deleting a record on its details page, the app returns to the list the
record was opened from, including that list's URL state (`PreviousPageService`
remembers the previous page); without such a list it opens the plain parent
list.

On small screens the filters are edited in the filter overlay. Until the user
opens it, a hidden `FilterComponent` of the entity list applies the filters from
the URL, e.g. when the user comes back from the details page of a record. Once
the overlay is opened, it owns the filters: two filter components would
overwrite each other's changes.

## Wide tables

The table scrolls sideways on its own, inside `HorizontalScrollComponent`
(`../horizontal-scroll/`), see the
[UX guidelines](../../../../../doc/compodoc_sources/concepts/ux-guidelines.md#styling).
