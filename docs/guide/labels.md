# Labels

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

`DataTable` renders no text of its own. Column headers and cells come from `columns`, and every other string comes from the `labels` prop. An entry that includes a number or a column name is a function, so each language can build the sentence its own way.

## `DataTableLabels`

| Entry                     | Type                                 | Where it appears                                                                                                  |
| ------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `loading`                 | `string`                             | In place of the table until the rows have arrived once, and while an empty answer from a server is being replaced |
| `empty`                   | `string`                             | In place of the table when there are no rows to show                                                              |
| `emptyAnnouncement`       | `string`                             | Announced by the results live region for that same empty result                                                   |
| `results`                 | `(shown, total) => string`           | The results region: rows on this page out of rows matched                                                         |
| `caption`                 | `(total, sortSummary) => string`     | The table caption; `sortSummary` is the output of the next two entries                                            |
| `unsorted`                | `string`                             | Passed to `caption` while no column is sorted                                                                     |
| `sortSummary`             | `(columnLabel, direction) => string` | Passed to `caption` while a column is sorted                                                                      |
| `sortedAnnouncement`      | `(columnLabel, direction) => string` | Announced after a column is sorted                                                                                |
| `sortClearedAnnouncement` | `string`                             | Announced after a sort is removed                                                                                 |
| `error`                   | `(message) => string`                | The error alert, wrapping the `errorMessage` prop                                                                 |
| `retry`                   | `string`                             | The retry button, shown when `onRetry` is passed                                                                  |
| `columnVisibility`        | `string`                             | Optional. The name of the column menu, shown when `onHiddenColumnsChange` is passed                               |
| `exportRows`              | `string`                             | Optional. The download button's tooltip and accessible name, shown when `exportFileName` is passed                |
| `filters`                 | `FilterLabels`                       | Optional. The filter controls' strings, below; the controls render only with `onFiltersChange` too                |
| `columnWidths`            | `ColumnWidthLabels`                  | Optional. The width controls' strings, below; they render only with `onColumnWidthsChange` too                    |
| `sorts`                   | `SortLabels`                         | Optional. The strings for several sorts, below; used only with `onSortsChange` too                                |
| `pagination`              | `PaginationLabels`                   | The page controls, below                                                                                          |

## `FilterLabels`

| Entry                | Type                                | Where it appears                                             |
| -------------------- | ----------------------------------- | ------------------------------------------------------------ |
| `panel`              | `string`                            | The name of the filter menu                                  |
| `control`            | `(columnLabel) => string`           | The name of each column's section in the menu                |
| `find`               | `string`                            | The box that narrows a list of more than ten values          |
| `blank`              | `string`                            | Stands for the empty value in a list and on its clear button |
| `minimum`, `maximum` | `string`                            | The names of a range's two number boxes                      |
| `values`             | `(columnLabel, values) => string`   | The text of the button that clears the chosen values         |
| `range`              | `(columnLabel, min, max) => string` | The same for a range; a bound that is not set is `undefined` |
| `clearValues`        | `(columnLabel, values) => string`   | The accessible name of the button that shows `values`        |
| `clearRange`         | `(columnLabel, min, max) => string` | The accessible name of the button that shows `range`         |
| `clearAll`           | `string`                            | The button shown once two filters are on                     |

Build `clearValues` and `clearRange` from the text of `values` and `range`. Someone using voice control says the words they see, so the name has to contain them. If you override one of the pair, override the other.

## `ColumnWidthLabels`

| Entry     | Type                      | Where it appears                                                                   |
| --------- | ------------------------- | ---------------------------------------------------------------------------------- |
| `control` | `string`                  | The heading over the sliders, or the name of their menu when it holds nothing else |
| `width`   | `(columnLabel) => string` | The name of each column's slider                                                   |
| `share`   | `(percent) => string`     | A slider's value above 768px, for assistive technology                             |
| `size`    | `(pixels) => string`      | The same at 768px and below                                                        |
| `reset`   | `string`                  | The button that resets the layout on screen                                        |

## `SortLabels`

| Entry                     | Type                   | Where it appears                                                    |
| ------------------------- | ---------------------- | ------------------------------------------------------------------- |
| `control`                 | `string`               | The name of the sort menu                                           |
| `column`, `direction`     | `(position) => string` | The label of each row's two selects, counting from 1                |
| `none`                    | `string`               | The column choice that removes the last sort                        |
| `ascending`, `descending` | `string`               | The two direction choices                                           |
| `announcement`            | `(sorts) => string`    | Announced instead of `sortedAnnouncement` for two or three sorts    |
| `summary`                 | `(sorts) => string`    | Passed to `caption` instead of `sortSummary` for two or three sorts |

`announcement` and `summary` take the sorts in order, each as `{ columnLabel, direction }`.

## `PaginationLabels`

| Entry                                               | Type                           | Where it appears                                        |
| --------------------------------------------------- | ------------------------------ | ------------------------------------------------------- |
| `pageSize`                                          | `string`                       | The label of the page size select                       |
| `navigation`                                        | `string`                       | The accessible name of the landmark around the controls |
| `firstPage`, `previousPage`, `nextPage`, `lastPage` | `string`                       | Each button's tooltip and accessible name               |
| `pageStatus`                                        | `(page, totalPages) => string` | The live region beside the controls                     |

## `SearchInputLabels`

`SearchInput` takes its own two: `name`, the accessible name, and `placeholder`.
