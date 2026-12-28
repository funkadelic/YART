# Sorting

Every column is sortable. A click on a header calls `onSortChange`, and a `sort` action cycles that column through ascending, descending and unsorted.

## Sort comparison

A column without its own `compare` uses the shared comparator in `src/components/compareRows.ts`. Numbers compare as numbers, everything else goes through the collator passed to `columns<T>()`, and blank values (`""`, `null`, `undefined` and `NaN`) sort last in both directions. Rows that compare equal are ordered by `getRowId`, so the same rows always come out in the same order.

Construct the collator once and reuse it; building one inside each comparison makes a sort slow. This app keeps one per language through `collatorFor` in `src/i18n/format.ts`. Put dates or a custom ordering in a column's own `compare`.

## Sorting by several columns

Pass `onSortsChange`, turn it into a `sorts` action, and give `labels` a `sorts` group, which `englishTableLabels` already has. `ColumnSort` is a type the package exports. Without both props, a Shift+click is a plain click, no Sort menu renders, and `state.thenSortBy` is ignored.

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

`parseTableState` and `serializeTableState` carry the later sorts whether or not the table shows them. A table without `onSortsChange` opens a two-sort link sorted by the first column alone, and a caller that writes the address back keeps both until a header click. [Decision record 24](../adr/0024-sort-by-several-columns.md) has the reasoning.

## Large row sets

Up to 5,000 rows sort while the table renders. Above that, a sort the table has not kept runs across frames, and the previous order stays on screen, marked busy, until it finishes. A table that opens on such a sort has no previous order, so it shows the `loading` label until then.

```mermaid
flowchart TD
    change["Rows or sorts change"] --> any{"Any sort on?"}
    any -->|no| given["Show the rows as given"]
    any -->|yes| kept{"Order kept from before?"}
    kept -->|yes| reuse["Reuse it"]
    kept -->|no| size{"More than 5,000 rows?"}
    size -->|no| render["Sort while rendering"]
    size -->|yes| frames["Sort across frames,<br/>old order, if any,<br/>stays on screen"]
    render --> settled["onSortSettled"]
    frames --> settled
    reuse --> settled
    given --> settled
```

`onSortSettled` runs when the sorts in `state` become the order on screen, so a caller that writes the address can wait for it. In [server mode](server-mode.md#while-a-page-loads) the server sorts, and the call comes when loading ends without an error, paging included. [Decision record 9](../adr/0009-cold-sort-across-frames.md) has the reasoning.
