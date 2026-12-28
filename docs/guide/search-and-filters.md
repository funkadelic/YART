# Search and filters

You search the rows before the table gets them. The table applies column filters itself, before it sorts. In [server mode](server-mode.md) your server does both, and you pass the value lists yourself.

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
    <DataTable
      search={
        <SearchInput
          value={term}
          onChange={handleSearch}
          labels={englishSearchLabels}
        />
      }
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
  );
}
```

`term` is what the box shows and `state.query` is the trimmed term the rows are filtered by. `SearchInput` is optional; any input that dispatches a `query` action works. Passed as `search`, the box shares a row with the Filters, Sort and Columns menus. You can also render it anywhere else on the page. Over a large collection, delay the `query` action with `useDebouncedCallback`, as `DatasetPage` does at 150 ms.

## Filtering columns

Declare `filter` on a column: `"values"` lists its values as checkboxes, and `"range"` takes a minimum and a maximum, on a column whose values are numbers or blank. Then pass `onFiltersChange`, turn it into a `filters` action, and give `labels` a `filters` group, which `englishTableLabels` already has. The Filters menu renders only when all three are there. It holds one section per column that declares `filter`, all closed when the menu opens. Under the menus, each filter that is on gets a button that says what it keeps and clears it. The package root also exports the `ColumnFilter` type the handler takes.

```tsx
// Assumes Part also has `qty: number`. A builder of its own, since one builder
// issues each id once.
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

The table applies `state.filters` with or without the controls, before it sorts. The lists are built from `rows`, so they follow your search, and they show the accessor's value, not what `renderCell` draws. A typed bound applies after a pause of 150 ms, or as the menu closes, unless the press that closes it clears a filter. Bounds are inclusive, and a row with a blank value is in no range. Keep the same `state.filters` array between changes, as `applyTableAction` does, because a new one filters and sorts again. `englishTableLabels.emptyAnnouncement` mentions only the search, so override it if a filter can empty your table.

Without the last argument, filters are neither read from the address nor written to it, and a `filter.` parameter of your own is carried through. With it, every key opening with `filter.` belongs to the table. Pass it to both functions or neither: with it on the parse alone, a filter the user has cleared stays in the address, and with it on the write alone, a link's filters are removed unread. If your page shows no filter controls, leave it out. Otherwise a link could filter the table with no way for the user to undo it.
