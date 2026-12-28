# Server mode

In server mode `rows` is one page that your server searched, filtered, sorted and cut. `server={{ rowCount, page, pageSize }}` says which page it is and out of how many rows, and the table shows the rows as given. The prop is all or nothing, so the table cannot page on the server and filter in the browser. Pass it from the first render on.

The table has no endpoint setting and makes no requests. Your code fetches each page and passes it in, so an existing API can keep its own request and response format, as long as your code translates both. This page uses the format the package can write for you.

## A complete example

The endpoint here answers `/api/parts` with `{ rows, rowCount, page, pageSize, filterValues }`.

```tsx
import { useCallback, useEffect, useState } from "react";
import {
  DataTable,
  DEFAULT_TABLE_STATE,
  applyTableAction,
  columns,
  englishTableLabels,
  serializeTableState,
  type ColumnFilterValues,
  type ServerMode,
  type TableAction,
  type TableState,
} from "yet-another-react-table";

interface Part {
  sku: string;
  name: string;
  bin: string;
  qty: number;
}

// Built once at module scope, as for any table.
const col = columns<Part>(new Intl.Collator("en-US"));
const PART_COLUMNS = [
  col.key("name", { label: "Part" }),
  col.key("bin", { label: "Bin", filter: "values" }),
  col.key("qty", { label: "Quantity", numeric: true, filter: "range" }),
];
type PartColumnId = (typeof PART_COLUMNS)[number]["id"];
const partId = (part: Part) => part.sku;

/** What the endpoint answers with. */
interface PartsPage extends ServerMode {
  rows: readonly Part[];
  filterValues: readonly ColumnFilterValues<PartColumnId>[];
}

/** What the table is given before the first answer. */
const NOTHING_YET: PartsPage = {
  rows: [],
  rowCount: 0,
  page: 1,
  pageSize: 10,
  filterValues: [],
};

/** A table of parts, one page from the server at a time. */
export function ServerPartsTable() {
  const [state, setState] =
    useState<TableState<PartColumnId>>(DEFAULT_TABLE_STATE);
  const [answered, setAnswered] = useState<{
    request: string;
    answer: PartsPage;
  } | null>(null);
  const [failed, setFailed] = useState<{
    request: string;
    message: string;
  } | null>(null);

  /** Moves the view through the one transition function. */
  const dispatch = useCallback((action: TableAction<PartColumnId>) => {
    setState((s) => applyTableAction(s, action));
  }, []);

  // Hiding a column changes no rows, so it stays out of the request.
  const request = serializeTableState(
    { ...state, hiddenColumnIds: [] },
    "",
    PART_COLUMNS,
  );

  // Both are derived during render. The effect sets neither of them.
  const errorMessage = failed?.request === request ? failed.message : null;
  const loading = errorMessage === null && answered?.request !== request;

  useEffect(() => {
    // A failure belongs to one request. Drop it once another is wanted.
    setFailed((kept) => (kept?.request === request ? kept : null));
    if (!loading) return;

    const controller = new AbortController();
    const { signal } = controller;
    fetch(`/api/parts${request}`, { signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return (await response.json()) as PartsPage;
      })
      .then(
        (answer) => {
          if (!signal.aborted) setAnswered({ request, answer });
        },
        (error: Error) => {
          if (!signal.aborted) {
            setFailed({ request, message: error.message });
          }
        },
      );
    // A replaced request is canceled, and nothing it brings back is kept.
    return () => controller.abort();
  }, [request, loading]);

  const shown = answered?.answer ?? NOTHING_YET;

  return (
    <DataTable
      server={shown}
      rows={shown.rows}
      filterValues={shown.filterValues}
      columns={PART_COLUMNS}
      getRowId={partId}
      state={state}
      onSortChange={(columnId) => dispatch({ type: "sort", columnId })}
      onPageChange={(page) => dispatch({ type: "page", page })}
      onPageSizeChange={(pageSize) => dispatch({ type: "pageSize", pageSize })}
      onHiddenColumnsChange={(hiddenColumnIds) =>
        dispatch({ type: "hiddenColumns", hiddenColumnIds })
      }
      onFiltersChange={(filters) => dispatch({ type: "filters", filters })}
      loading={loading}
      datasetReady={answered !== null}
      errorMessage={errorMessage}
      onRetry={() => setFailed(null)}
      labels={englishTableLabels}
    />
  );
}
```

The last answer and the last failure are each kept beside the request they belong to. The old rows stay up while the next page loads, and an answer to a replaced request never reaches the screen.

For a search box, pass a `SearchInput` as `search` and dispatch a `query` action, as [Adding search](search-and-filters.md#adding-search) does. Delay the action with `useDebouncedCallback`, or every keystroke sends a request.

## What your server gets

`serializeTableState` writes the view as a query string, with the same [keys as a shareable link](shareable-links.md#the-keys). With a search box added to the example above, a search for "bolt" with a sort and two filters asks for:

```http
GET /api/parts?q=bolt&sort=-qty&page=2&size=25&filter.bin=A1&filter.bin=B4&filter.qty=min.5&filter.qty=max.100
```

| Key                 | Meaning                                                                                                                         | When it is left out |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `q`                 | The search term                                                                                                                 | No search           |
| `sort`              | A column id, with a hyphen in front for descending. Repeats once per sort, the first sort first, up to three                    | No sort             |
| `page`              | The page asked for, from 1                                                                                                      | 1                   |
| `size`              | Rows per page: 10, 25, 50 or 100                                                                                                | 10                  |
| `filter.<columnId>` | A chosen value, repeated once per value, where any of them matches. For a range, `min.` or `max.` and the bound, both inclusive | No filter           |

An untouched table asks for the bare `/api/parts`. Pass your columns last, or the filters are left out too. More than one `sort` needs `onSortsChange` ([decision record 24](../adr/0024-sort-by-several-columns.md)).

A server in JavaScript can read the query back with `parseTableState`, and fill in the defaults:

```ts
const COLUMN_IDS = PART_COLUMNS.map((column) => column.id);
const view = {
  ...DEFAULT_TABLE_STATE,
  ...parseTableState(search, COLUMN_IDS, PART_COLUMNS),
};
```

In a React Server Components app, server components cannot call it, as [Package format](getting-started.md#package-format) explains.

The query is untrusted input, like any other. `parseTableState` drops unknown columns, page sizes the table does not offer and bounds that are not numbers. The search term and the filter values arrive as typed, and the page can be any positive whole number, however large. Pass them to a database as bound parameters.

## What to send back

The answer to the request above, when 27 parts match:

```json
{
  "rows": [
    { "sku": "B-114", "name": "Carriage bolt", "bin": "A1", "qty": 6 },
    { "sku": "B-207", "name": "Eye bolt", "bin": "B4", "qty": 5 }
  ],
  "rowCount": 27,
  "page": 2,
  "pageSize": 25,
  "filterValues": [{ "columnId": "bin", "values": ["A1", "B4", "C2"] }]
}
```

- `rows`: one page, in the order to show it
- `rowCount`: how many rows match the search and filters, across all pages
- `page` and `pageSize`: which page the rows really are
- `filterValues`: the lists for columns filtered by value, described in [Filter lists](#filter-lists). Leave it out if no column has one, and make it optional in `PartsPage`

For a failure, answer with an error status. The example turns that into `errorMessage`.

Your server clamps the page. A user can ask for page 9 of 3, from an old link or after rows were deleted. Answer with the last page and its number, and the table shows that page's number while `state.page` stays as it was.

Zero rows with a positive `rowCount` is not an empty result. The table stays, with its page controls, so users can go back. Only a `rowCount` of 0 shows the `empty` label.

## While a page loads

Derive `loading` during render, as the example does, so it is true from the first render in which the wanted request differs from the one on screen. Set by your effect, it would arrive a render late. The table's effects run before yours, so it would report a new sort as settled, and announce it, over the old rows.

Until the answer arrives the old rows stay, marked busy, and the controls keep working. If the last answer was empty there are no old rows, so the `loading` label shows until the next one arrives.

- The page number, page size, sort arrows, caption wording and filter buttons follow `state` at once. The page number stops at the last page of the total on screen
- The row numbers and total given to assistive technology, the announcements and `onSortSettled` wait for the rows
- After a search or a filter, the page count stays the old one until the answer arrives

`onSortSettled` is called when loading ends without an error, and when the sorts change with nothing loading. Paging therefore calls it too, but a page served from your own cache with the same sorts does not.

## Filter lists

The table cannot read a column's values from one page, so pass them as `filterValues`, such as `[{ columnId: "bin", values: ["A1", "B4"] }]`. Each list shows in your order, with a repeated value once, and `""` stands for a blank. A chosen value that the list lacks comes first, so it can be unchecked.

A `"values"` column with no entry has no section in the Filters menu. A filter already set on it, from a link for example, keeps the button that clears it. A `"range"` column needs no list.

Keep passing the last lists while a page loads. A column whose entry goes away loses its section, even an open one.

Which values a list holds is up to your server. The demo's lists follow the search and ignore the filters, so checking a value never shrinks its own list.

## What the table does not do

It does not fetch, cancel, retry or cache. Retries are yours to write, and `errorMessage` is what you pass once you give up. The error replaces the table. The search box stays, and after a first page has arrived, so do the menus. With `onRetry`, focus that was in the table or its page controls moves to the retry button. That button goes away when pressed, so move focus somewhere first, such as your search box.

`rowCount` is required, so a server that cannot count its matches is not supported.

The demo's [server page](https://funkadelic.github.io/YART/server.html) runs server mode against a mock server, and [decision record 26](../adr/0026-one-page-from-a-server.md) has the reasoning.
