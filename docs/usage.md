# Usage guide

The table comes in two pieces. `DataTable<T, Id>` renders any collection and holds no state: the sort, the page, the page size, the search term, the hidden columns and the column filters arrive in one `state` object, and every user action comes back out as a callback. The component above it, the container, keeps that object and decides what comes next. In this app the container is `DatasetPage`.

Start from the [minimal table](../README.md#a-minimal-table) in the README, which has the install command and the stylesheet import. The shorter examples below spread its props as `tableProps`.

## Package format

The package is ESM only. Its entry opens with a `"use client"` directive, so a server-component framework treats the table as a client component. That marks every export as client code, the helpers included. In a React Server Components app, call `parseTableState`, `serializeTableState`, `applyTableAction`, `DEFAULT_TABLE_STATE` and the English labels from a client component, not a server one. A TypeScript project whose bundler does not declare CSS imports adds `declare module "*.css";` to a declaration file.

`columns<T>()` takes an `Intl.Collator` that the app builds, so the sort follows whichever language the app picks.

## Styling

The table takes every color, spacing, font size and corner radius from CSS custom properties, and those properties are the stable contract. The stylesheet's class names, `yart-<Component>__<class>`, are best-effort and may change in any release, so override through the properties rather than the classes.

| Family    | Properties                                                                                                                                                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Color     | `--yart-color-surface`, `--yart-color-surface-raised`, `--yart-color-surface-hover`, `--yart-color-text`, `--yart-color-text-muted`, `--yart-color-border`, `--yart-color-border-strong`, `--yart-color-rule`, `--yart-color-accent`, `--yart-color-error`, `--yart-color-focus-ring`, `--yart-color-brand`, `--yart-color-brand-contrast` |
| Space     | `--yart-space-1`, `--yart-space-1-5`, `--yart-space-2`, `--yart-space-2-5`, `--yart-space-3`, `--yart-space-4`, `--yart-space-5`, `--yart-space-6`, `--yart-space-8`, `--yart-space-10`, `--yart-space-11`                                                                                                                                 |
| Font size | `--yart-font-size-sm`, `--yart-font-size-base`, `--yart-font-size-lg`, `--yart-font-size-xl`, `--yart-font-size-2xl`                                                                                                                                                                                                                       |
| Radius    | `--yart-radius-sm`, `--yart-radius-md`                                                                                                                                                                                                                                                                                                     |

The defaults live in `@layer yart`, so any unlayered rule overrides one without a specificity contest:

```css
:root {
  --yart-color-accent: #6d28d9;
}
```

Light and dark follow the page's `color-scheme`, set on the root or on any ancestor of the table. There is no attribute to set.

The package handles forced colors mode. Its remap sits outside the layer on `:root:root:root`, so it beats a `:root` override like the one above, or a themed one such as `:root[data-theme="dark"]`, whatever order the stylesheets load in. A host rule more specific than that, or an override set on an element below the root, still wins under forced colors, so a host that writes one should remap it too.

The table draws no focus ring of its own and cancels none, so the browser's or the host's focus style applies. `--yart-color-focus-ring` is there for a host that wants the ring in the table's palette.

With the `stickyHeader` prop, on screens wider than 768px the header row sticks to the top of the window. A host with a fixed header or a dropdown that overlaps the table gives it a `z-index` of 1 or more. A host with a fixed header also sets `--yart-sticky-offset` to that header's height, such as `4rem`. Unset, it is zero. Inside a wrapper with `overflow: hidden`, `auto` or `scroll`, the header follows that wrapper instead of the window, so reset the offset on the wrapper with `--yart-sticky-offset: 0px`. Write zero with its unit, because a unitless `0` removes the room that keeps a focused control clear of the header. [Decision record 21](adr/0021-sticky-header-on-wide-screens.md) has the reasoning.

With the `pinFirstColumn` prop, at 768px and below the first visible column stays in view while the others scroll sideways. A host dropdown that overlaps the table needs a `z-index` of 1 or more there too. Content in another column with a `z-index` of 1 or more paints over the pinned cell in its row, and a menu that also covers the rows below needs 2 or more. When a control inside the table that overlaps the pinned column takes keyboard focus, even on purpose as in a menu that opens backward, the table scrolls back to move it clear. The column takes at most 45% of the table's visible width, and a single word wider than that breaks mid-word.

## Adding search

`DataTable` does not search. Keep the committed term in `state.query`, filter the rows yourself, and pass the result as `rows`. A `query` action also returns the table to page 1.

```tsx
import { useCallback, useMemo, useState } from "react";
import {
  DataTable,
  DEFAULT_TABLE_STATE,
  SearchInput,
  applyTableAction,
  columns,
  englishSearchLabels,
  englishTableLabels,
  type TableState,
} from "yet-another-react-table";

interface Part {
  sku: string;
  name: string;
}

const col = columns<Part>(new Intl.Collator("en-US"));
const PART_COLUMNS = [col.key("name", { label: "Part" })];
type PartColumnId = (typeof PART_COLUMNS)[number]["id"];
const partId = (part: Part) => part.sku;

export function SearchablePartsTable({ parts }: { parts: readonly Part[] }) {
  const [state, setState] =
    useState<TableState<PartColumnId>>(DEFAULT_TABLE_STATE);
  const [term, setTerm] = useState("");

  const handleSearch = useCallback((next: string) => {
    setTerm(next);
    setState((s) => applyTableAction(s, { type: "query", query: next.trim() }));
  }, []);

  const matching = useMemo(() => {
    const needle = state.query.toLowerCase();
    return parts.filter((part) => part.name.toLowerCase().includes(needle));
  }, [parts, state.query]);

  return (
    <>
      <SearchInput
        value={term}
        onChange={handleSearch}
        labels={englishSearchLabels}
      />
      <DataTable
        rows={matching}
        columns={PART_COLUMNS}
        getRowId={partId}
        state={state}
        onSortChange={(columnId) =>
          setState((s) => applyTableAction(s, { type: "sort", columnId }))
        }
        onPageChange={(page) =>
          setState((s) => applyTableAction(s, { type: "page", page }))
        }
        onPageSizeChange={(pageSize) =>
          setState((s) => applyTableAction(s, { type: "pageSize", pageSize }))
        }
        loading={false}
        datasetReady
        errorMessage={null}
        labels={englishTableLabels}
      />
    </>
  );
}
```

`term` is what the box shows and `state.query` is the trimmed term the rows are filtered by. `SearchInput` is optional; any input that dispatches a `query` action works. Over a large collection, delay the `query` action with `useDebouncedCallback`, as `DatasetPage` does at 150 ms.

## Sorting by several columns

Pass `onSortsChange`, turn it into a `sorts` action, and give `labels` a `sorts` group, which `englishTableLabels` already has. `ColumnSort` is a type the package exports. Without both props, a Shift+click is a plain click, no Sort control renders, and `state.thenSortBy` is ignored.

```tsx
const onSortsChange = useCallback(
  (sorts: readonly ColumnSort<PartColumnId>[]) => {
    setState((s) => applyTableAction(s, { type: "sorts", sorts }));
  },
  [],
);

<DataTable
  {...tableProps}
  state={state}
  onSortsChange={onSortsChange}
  labels={englishTableLabels}
/>;
```

The first sort stays in `sortColumnId` and `sortDirection`, and `thenSortBy` holds the ones that break its ties. The table sorts by the first three known columns, once each. If the first names no column, the next one takes its place. Nothing sorts while `sortColumnId` or `sortDirection` is null.

Shift+click on a column adds it ascending, then turns it descending, then removes it, and removing the first sort promotes the second. With three sorts on, adding a fourth does nothing. A plain click drops the later sorts. On the first column it goes on through the cycle of ascending, descending and unsorted, and any other column starts ascending.

`parseTableState` and `serializeTableState` carry the later sorts whether or not the table shows them. A table without `onSortsChange` opens a two-sort link sorted by the first column alone, and a caller that writes the address back keeps both until a header click. [Decision record 24](adr/0024-sort-by-several-columns.md) has the reasoning.

## Hiding columns

Pass `onHiddenColumnsChange`, turn it into a `hiddenColumns` action, and give `labels` a `columnVisibility` entry, which `englishTableLabels` already has. Without both the handler and the label, no control renders.

The table applies `state.hiddenColumnIds` with or without the control. `parseTableState` reads `hide` from the address, so if your page has no way to show a column again, leave `hiddenColumnIds` out of the parsed state.

```tsx
const onHiddenColumnsChange = useCallback(
  (hiddenColumnIds: readonly PartColumnId[]) => {
    setState((s) =>
      applyTableAction(s, { type: "hiddenColumns", hiddenColumnIds }),
    );
  },
  [],
);

<DataTable
  {...tableProps}
  state={state}
  onHiddenColumnsChange={onHiddenColumnsChange}
  labels={englishTableLabels}
/>;
```

Keep passing the full `columns` array. The table leaves out the columns listed in `state.hiddenColumnIds`, and filtering out the sorted column yourself drops the sort.

## Filtering columns

Declare `filter` on a column: `"values"` lists its values as checkboxes, and `"range"` takes a minimum and a maximum, on a column whose values are numbers or blank. Then pass `onFiltersChange`, turn it into a `filters` action, and give `labels` a `filters` group, which `englishTableLabels` already has. A control renders only when all three are there. The package root also exports the `ColumnFilter` type the handler takes.

```tsx
// A builder of its own, since one builder issues each id once.
const col = columns<Part>(new Intl.Collator("en-US"));
const PART_COLUMNS = [
  col.key("name", { label: "Part", filter: "values" }),
  col.key("qty", { label: "Quantity", numeric: true, filter: "range" }),
];
type PartColumnId = (typeof PART_COLUMNS)[number]["id"];
const COLUMN_IDS = PART_COLUMNS.map((column) => column.id);

const onFiltersChange = useCallback(
  (filters: readonly ColumnFilter<PartColumnId>[]) => {
    setState((s) => applyTableAction(s, { type: "filters", filters }));
  },
  [],
);

<DataTable
  {...tableProps}
  columns={PART_COLUMNS}
  state={state}
  onFiltersChange={onFiltersChange}
  labels={englishTableLabels}
/>;

// To carry filters in the address, pass the columns last to both functions.
parseTableState(window.location.search, COLUMN_IDS, PART_COLUMNS);
serializeTableState(state, window.location.search, PART_COLUMNS);
```

The table applies `state.filters` with or without the controls, before it sorts. The lists are built from `rows`, so they follow your search, and they show the accessor's value, not what `renderCell` draws. Bounds are inclusive, and a row with a blank value is in no range. Keep the same `state.filters` array between changes, as `applyTableAction` does, because a new one filters and sorts again. `englishTableLabels.emptyAnnouncement` mentions only the search, so override it if a filter can empty your table.

Without the last argument, filters are neither read from the address nor written to it, and a `filter.` parameter of your own is carried through. With it, every key opening with `filter.` belongs to the table. Pass it to both functions or neither: with it on the parse alone, a filter the reader has cleared stays in the address, and with it on the write alone, a link's filters are removed unread. If your page shows no filter controls, leave it out. Otherwise a link could filter the table with no way for the reader to undo it.

## Resizing columns

Pass `onColumnWidthsChange` and give `labels` a `columnWidths` group, which `englishTableLabels` already has. Without both, no width control or drag handle renders. Hold the value with `useState` and pass the setter as the callback, which receives the whole next value. The package root exports its type, `ColumnWidths`, with `ColumnShare` and `ColumnSize` for the entries.

```tsx
const [columnWidths, setColumnWidths] = useState<ColumnWidths<PartColumnId>>({
  wide: [],
  narrow: [],
});

<DataTable
  {...tableProps}
  columnWidths={columnWidths}
  onColumnWidthsChange={setColumnWidths}
  labels={englishTableLabels}
/>;
```

Both lists are required, and neither applies to the other's layout. `wide` holds a `share` per column, a percentage of the table from 0 to 100, drawn above 768px. `narrow` holds a `size` per column in CSS pixels, drawn at 768px and below.

The table ignores an entry for a column it does not have, a second entry for the same column, and a number it cannot use. A share of 0, like any value outside the range, counts as no share, and a size has to be finite and above 0. Once one shown column has a share, the table gives each column without one the average and scales them all to add up to 100. A column pinned with `pinFirstColumn` takes no size.

The table draws `columnWidths` with or without the controls and stores nothing, so saving it is your job. The callback runs on every step of a slider, and once when a drag is released.

## Labels

The package exports English copy for both components, `englishTableLabels` and `englishSearchLabels`. It names no dataset, so spread it and override the entries that need your wording:

```tsx
import {
  englishTableLabels,
  type DataTableLabels,
} from "yet-another-react-table";

const PART_LABELS: DataTableLabels = {
  ...englishTableLabels,
  empty: "No parts match the search.",
  pagination: { ...englishTableLabels.pagination, pageSize: "Parts per page" },
};
```

`DataTable` renders no text of its own. Every string comes from the `labels` prop. An entry that includes a number or a column name is a function, so each language can build the sentence its own way.

| Entry                     | Type                                 | Where it appears                                                                                   |
| ------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `loading`                 | `string`                             | In place of the table until the rows have arrived once                                             |
| `empty`                   | `string`                             | In place of the table when the search or a filter matches nothing                                  |
| `emptyAnnouncement`       | `string`                             | Announced by the results live region for that same empty result                                    |
| `results`                 | `(shown, total) => string`           | The results region: rows on this page out of rows matched                                          |
| `caption`                 | `(total, sortSummary) => string`     | The table caption; `sortSummary` is the output of the next two entries                             |
| `unsorted`                | `string`                             | Passed to `caption` while no column is sorted                                                      |
| `sortSummary`             | `(columnLabel, direction) => string` | Passed to `caption` while a column is sorted                                                       |
| `sortedAnnouncement`      | `(columnLabel, direction) => string` | Announced after a column is sorted                                                                 |
| `sortClearedAnnouncement` | `string`                             | Announced after a sort is removed                                                                  |
| `error`                   | `(message) => string`                | The error alert, wrapping the `errorMessage` prop                                                  |
| `retry`                   | `string`                             | The retry button, shown when `onRetry` is passed                                                   |
| `columnVisibility`        | `string`                             | Optional. The name of the column control, shown when `onHiddenColumnsChange` is passed             |
| `filters`                 | `FilterLabels`                       | Optional. The filter controls' strings, below; the controls render only with `onFiltersChange` too |
| `columnWidths`            | `ColumnWidthLabels`                  | Optional. The width controls' strings, below; they render only with `onColumnWidthsChange` too     |
| `sorts`                   | `SortLabels`                         | Optional. The strings for several sorts, below; used only with `onSortsChange` too                 |
| `pagination`              | `PaginationLabels`                   | The page controls, below                                                                           |

`FilterLabels`:

| Entry                | Type                                | Where it appears                                             |
| -------------------- | ----------------------------------- | ------------------------------------------------------------ |
| `control`            | `(columnLabel) => string`           | The name of each column's filter control                     |
| `find`               | `string`                            | The box that narrows a list of more than ten values          |
| `blank`              | `string`                            | Stands for the empty value in a list and on its clear button |
| `minimum`, `maximum` | `string`                            | The names of a range's two number boxes                      |
| `clearValues`        | `(columnLabel, values) => string`   | The button that names the chosen values and clears them      |
| `clearRange`         | `(columnLabel, min, max) => string` | The same for a range; a bound that is not set is `undefined` |
| `clearAll`           | `string`                            | The button shown once two filters are on                     |

`ColumnWidthLabels`:

| Entry     | Type                      | Where it appears                                       |
| --------- | ------------------------- | ------------------------------------------------------ |
| `control` | `string`                  | The name of the width control                          |
| `width`   | `(columnLabel) => string` | The name of each column's slider                       |
| `share`   | `(percent) => string`     | A slider's value above 768px, for assistive technology |
| `size`    | `(pixels) => string`      | The same at 768px and below                            |
| `reset`   | `string`                  | The button that resets the layout on screen            |

`SortLabels`:

| Entry                     | Type                   | Where it appears                                                    |
| ------------------------- | ---------------------- | ------------------------------------------------------------------- |
| `control`                 | `string`               | The name of the sort control                                        |
| `column`, `direction`     | `(position) => string` | The label of each row's two selects, counting from 1                |
| `none`                    | `string`               | The column choice that removes the last sort                        |
| `ascending`, `descending` | `string`               | The two direction choices                                           |
| `announcement`            | `(sorts) => string`    | Announced instead of `sortedAnnouncement` for two or three sorts    |
| `summary`                 | `(sorts) => string`    | Passed to `caption` instead of `sortSummary` for two or three sorts |

`announcement` and `summary` take the sorts in order, each as `{ columnLabel, direction }`.

`PaginationLabels`:

| Entry                                               | Type                           | Where it appears                                        |
| --------------------------------------------------- | ------------------------------ | ------------------------------------------------------- |
| `pageSize`                                          | `string`                       | The label of the page size select                       |
| `navigation`                                        | `string`                       | The accessible name of the landmark around the controls |
| `firstPage`, `previousPage`, `nextPage`, `lastPage` | `string`                       | Each button's tooltip and accessible name               |
| `pageStatus`                                        | `(page, totalPages) => string` | The live region beside the controls                     |

`SearchInput` takes its own two: `name`, the accessible name, and `placeholder`.

## Props

| Prop                    | Type                                                                                                                 | Description                                                                                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rows`                  | `readonly T[]`                                                                                                       | Rows to display, already searched by the caller. The table applies column filters itself.                                                                                                                                      |
| `columns`               | `readonly Column<T, Id>[]`                                                                                           | Built with `columns<T>()`. The id union is inferred from this array alone.                                                                                                                                                     |
| `getRowId`              | `(row: T) => string`                                                                                                 | Must be unique per row and keep one identity across renders. See below.                                                                                                                                                        |
| `state`                 | `TableState<Id>`                                                                                                     | The sorts, page, page size, search term, hidden columns and filters. See Table state.                                                                                                                                          |
| `onSortChange`          | `(columnId: Id) => void`                                                                                             | A header was activated, without Shift where `onSortsChange` is in use. Feed it to `applyTableAction` to get the next state.                                                                                                    |
| `onSortsChange`         | `(sorts: readonly ColumnSort<Id>[]) => void`                                                                         | Optional. Shift+click or the sort control changed the sorts; receives the whole next list. Needs a `sorts` label group too.                                                                                                    |
| `onPageChange`          | `(page: number) => void`                                                                                             | A pagination control was activated.                                                                                                                                                                                            |
| `onPageSizeChange`      | `(pageSize: number) => void`                                                                                         | The page size select changed.                                                                                                                                                                                                  |
| `onHiddenColumnsChange` | `(hiddenColumnIds: readonly Id[]) => void`                                                                           | Optional. A column was shown or hidden; receives the whole next list. The control renders only with a `columnVisibility` label too.                                                                                            |
| `stickyHeader`          | `boolean`                                                                                                            | Optional. Keeps the header row in view as the page scrolls, above 768px. A control pushed past the table's edge is then no longer scrolled into view when it takes focus.                                                      |
| `pinFirstColumn`        | `boolean`                                                                                                            | Optional. Keeps the first visible column in view in a sideways scroll at 768px and below. Match `--yart-color-surface` to what is behind the table. At that width, `@container` and `cqi` in cells measure the table.          |
| `columnWidths`          | `ColumnWidths<Id>`                                                                                                   | Optional. Shares for above 768px and pixel sizes for 768px and below, drawn with or without the controls. See Resizing columns.                                                                                                |
| `onColumnWidthsChange`  | `(widths: ColumnWidths<Id>) => void`                                                                                 | Optional. A width was set or reset; receives the whole next value. The controls render only with a `columnWidths` label group too.                                                                                             |
| `onFiltersChange`       | `(filters: readonly ColumnFilter<Id>[]) => void`                                                                     | Optional. A filter was set or cleared; receives the whole next list. The controls render only with a `filters` label group and a column that declares `filter`.                                                                |
| `loading`               | `boolean`                                                                                                            | True while a request is in flight. A refetch leaves the table mounted and marks it busy.                                                                                                                                       |
| `datasetReady`          | `boolean`                                                                                                            | False until the collection has arrived at least once. The `loading` label renders only while `loading` is true and this is false, so a refetch that returns no rows does not claim a download.                                 |
| `errorMessage`          | `string \| null`                                                                                                     | Renders in place of the table, in a live region so it is announced. Text, not an error object, so no component tier sees a cause. Pass `onRetry` alongside it when the failure is not something editing the query can correct. |
| `onRetry`               | `() => void`                                                                                                         | Optional. Called when the user activates the retry control. Omit it when the caller has no retry to offer.                                                                                                                     |
| `onSortSettled`         | `(sortColumnId: Id \| null, sortDirection: "asc" \| "desc" \| null, thenSortBy?: readonly ColumnSort<Id>[]) => void` | Optional. Called whenever the sorts in `state` become the order on screen. A sort the table has not kept over more than 5,000 rows finishes across frames, so a caller writing the address can wait for this.                  |
| `labels`                | `DataTableLabels`                                                                                                    | Every string the table renders. See Labels.                                                                                                                                                                                    |

If both `loading` and `errorMessage` are set, `errorMessage` wins. Every column is sortable.

## Table state

| Field             | Type                                       | Default     | Meaning                                                                                                                    |
| ----------------- | ------------------------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `sortColumnId`    | `Id \| null`                               | `null`      | The sorted column, the first one when there are several                                                                    |
| `sortDirection`   | `"asc" \| "desc" \| null`                  | `null`      | Its direction                                                                                                              |
| `thenSortBy`      | `readonly ColumnSort<Id>[] \| undefined`   | `undefined` | Optional. The later sorts, each `{ columnId, direction }`; absent means none                                               |
| `page`            | `number`                                   | `1`         | The page, counted from 1                                                                                                   |
| `pageSize`        | `number`                                   | `10`        | Rows per page, one of `PAGE_SIZE_OPTIONS`                                                                                  |
| `query`           | `string`                                   | `""`        | The committed search term                                                                                                  |
| `hasSorted`       | `boolean`                                  | `false`     | True once a sort has been applied, even if it was removed again, so the removal is announced                               |
| `hiddenColumnIds` | `readonly Id[] \| undefined`               | `undefined` | Optional. The hidden columns; absent means none. A list naming every column hides none                                     |
| `filters`         | `readonly ColumnFilter<Id>[] \| undefined` | `undefined` | Optional. One entry per filtered column: `{ columnId, type: "values", values }` or `{ columnId, type: "range", min, max }` |

Start from `DEFAULT_TABLE_STATE` and move it only through `applyTableAction`, which takes seven actions: `sort`, `sorts`, `page`, `pageSize`, `query`, `hiddenColumns` and `filters`. A `sort` action cycles the same column ascending, descending, unsorted, starts a different column ascending, and drops `thenSortBy`. A `sorts` action takes the whole next list. A `sort`, `sorts`, `pageSize`, `query` or `filters` action returns the table to page 1; `page` and `hiddenColumns` do not. `parseTableState` and `serializeTableState` own the five keys `q`, `sort`, `page`, `size` and `hide`, so a host page that already uses one of them for something else has to rename its own. A caller that passes them its columns also gives them every key opening with `filter.`.

## What `getRowId` has to guarantee

It does two jobs: it keys the rows for reconciliation, and it breaks ties between equal values in the sort. So no two rows may share an id. If two do, React can reuse one row's DOM for the other, and the tiebreak cannot order the pair.

It returns a string, and the tiebreak compares that string as text, so an id that is really a number has to be padded to sort as one. Unpadded, `"2"` sorts after `"1934976309"`, so the city with id 2 comes after every city it ties with. `cityRowId` pads to ten digits for that reason.

The function itself has to keep one identity across renders, which is why `cityRowId` is declared at module scope. The sort cache and the background sort both key on it, so passing a new function on every render re-sorts the rows each time, and above 5,000 rows it restarts a sort that is still running.

## Columns

Columns are built with `columns<T>()`, which returns two methods. `key` names a field on the row and reads it; `accessor` computes a value the row does not carry:

```tsx
const col = columns<Part>(new Intl.Collator("en-US"));

col.key("name", { label: "Part" });
col.accessor("total", (row) => row.qty * row.unitPrice, { label: "Total" });
```

`key` is constrained to the row type's own string keys, so a misspelled field is a compile error rather than a column of `undefined`. `accessor` takes any id, because its value is computed and answers to no field.

Ids have to be unique. A builder throws on an id it has already issued, so use one builder per column array.

| Option       | Type                          | Default                                                                                                                                                         |
| ------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`      | `string`                      | Required. The header text and the column's name in sort announcements                                                                                           |
| `numeric`    | `boolean`                     | `false`. When true, cells align to the end and use tabular figures                                                                                              |
| `renderCell` | `(value, row) => ReactNode`   | The value as a string, or an empty cell when it is `null` or `undefined`                                                                                        |
| `filter`     | `"values" \| "range"`         | None. Lists the column's values, or, for numbers, takes a minimum and maximum. See Filtering columns                                                            |
| `compare`    | `(a, b, direction) => number` | The shared comparator, below                                                                                                                                    |
| `width`      | `string`                      | None. A CSS width for the header cell. Above 768px, once any shown column has a share from `columnWidths`, every column takes one and `width` no longer applies |

`renderCell` and `compare` receive the column's value already read, so neither has to know where it came from:

```tsx
const COUNT = new Intl.NumberFormat("en-US");

col.key("qty", {
  label: "Quantity",
  numeric: true,
  renderCell: (value) => COUNT.format(value),
  compare: (a, b, direction) => (direction === "asc" ? a - b : b - a),
});
```

A custom `compare` gets the direction and returns the order for that direction, so it decides where blank values go. Rows it calls equal are still ordered by `getRowId` afterward.

The header and the cells both come from the column array, so adding or reordering a column is one edit.

## Sort comparison

A column without its own `compare` uses the shared comparator in `src/components/compareRows.ts`. Numbers compare as numbers, everything else goes through the collator passed to `columns<T>()`, and blank values (`""`, `null`, `undefined` and `NaN`) sort last in both directions. Rows that compare equal are ordered by `getRowId`, so the same rows always come out in the same order.

Construct the collator once and reuse it; building one inside each comparison is what makes a sort slow. This app keeps one per language through `collatorFor` in `src/i18n/format.ts`. Put dates or a custom ordering in a column's own `compare`.

## Page size options

The page size select offers `PAGE_SIZE_OPTIONS`, a fixed package export: 10, 25, 50 and 100. The default is `DEFAULT_TABLE_STATE.pageSize`, 10, and it has to be one of the options. The same list validates `size` in the address, so a link naming a size that was removed opens at the default.

The first, previous, next and last controls hide when there is only one page; the page size select stays. A page past the end of the results shows the last page without changing the stored page.
