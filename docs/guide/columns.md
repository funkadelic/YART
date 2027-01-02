# Columns

## Building columns

Columns are built with `columns<T>()`, which returns two methods. `key` names a field on the row and reads it; `accessor` computes a value the row does not carry:

```tsx
const col = columns<Part>(new Intl.Collator("en-US"));

col.key("name", { label: "Part" });
col.accessor("total", (row) => row.qty * row.unitPrice, { label: "Total" });
```

`key` is constrained to the row type's own string keys, so a misspelled field is a compile error rather than a column of `undefined`. `accessor` takes any id, because its value is computed.

Ids have to be unique. A builder throws on an id it has already issued, so use one builder per column array.

| Option        | Type                                                    | Default                                                                                                                                                         |
| ------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`       | `string`                                                | Required. The header text and the column's name in sort announcements                                                                                           |
| `numeric`     | `boolean`                                               | `false`. When true, cells align to the end and use tabular figures                                                                                              |
| `renderCell`  | `(value, row) => ReactNode`                             | The value as a string, or an empty cell when it is `null` or `undefined`                                                                                        |
| `filter`      | `"values" \| "range"`                                   | None. Lists the column's values, or, for numbers, takes a minimum and maximum. See [Filtering columns](search-and-filters.md#filtering-columns)                 |
| `compare`     | `(a, b, direction) => number`                           | The [shared comparator](sorting.md#sort-comparison)                                                                                                             |
| `exportValue` | `(value, row) => string \| number \| null \| undefined` | The column's own value. What a [download](#downloading-rows) holds for the column                                                                               |
| `width`       | `string`                                                | None. A CSS width for the header cell. Above 768px, once any shown column has a share from `columnWidths`, every column takes one and `width` no longer applies |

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

## Formatting cells

`renderCell` returns what a cell shows: text or any React node. Its second argument is the whole row, so a cell can combine several fields. This one links each part's name to its page and adds the SKU:

```tsx
col.key("name", {
  label: "Part",
  renderCell: (name, part) => (
    <a href={`/parts/${encodeURIComponent(part.sku)}`}>
      {name} ({part.sku})
    </a>
  ),
});
```

To format a single cell differently, check the value or the row inside the function.

Sorting and column filters still use the column's own value, not what `renderCell` returns. Here the column sorts by `name` alone. To sort or filter on a combined value, compute it with `accessor`.

## Hiding columns

Pass `onHiddenColumnsChange`, turn it into a `hiddenColumns` action, and give `labels` a `columnVisibility` entry, which `englishTableLabels` already has. Without both the handler and the label, no control renders. The checkboxes open from a Columns menu above the table.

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

## Resizing columns

Pass `onColumnWidthsChange` and give `labels` a `columnWidths` group, which `englishTableLabels` already has. Without both, no width control or drag handle renders. The sliders sit under the checkboxes in the Columns menu, or in a menu of their own on a table that cannot hide columns. Hold the value with `useState` and pass the setter as the callback, which receives the whole next value. The package root exports its type, `ColumnWidths`, with `ColumnShare` and `ColumnSize` for the entries.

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

An entry for a column the table does not have is not drawn, but stays in the value the callback gets, so the column has its width when it returns. A reset clears it too, in the layout on screen. A second entry for the same column and a number the table cannot use are dropped. A share of 0, like any value outside the range, counts as no share, and a size has to be finite and above 0. Once one shown column has a share, the table gives each column without one the average and scales them all to add up to 100. A column pinned with `pinFirstColumn` takes no size.

The table draws `columnWidths` with or without the controls and stores nothing, so saving it is your job. The callback runs on every step of a slider, and once when a drag is released.

## Downloading rows

Pass `exportFileName`, extension included, and give `labels` an `exportRows` entry, which `englishTableLabels` already has. A button beside the menus then saves a CSV file:

```tsx
<DataTable {...tableProps} exportFileName="parts.csv" />
```

The file holds every row that matches, not only the page on screen, in the sorted order. Hidden columns are left out. The button is disabled while `loading` is true or a sort is running. With `server` set the table has one page of rows, so no button renders.

Each field is the column's own value, not what `renderCell` returns, so numbers stay numbers in a spreadsheet. Set `exportValue` to write something else, for example when the value is a date, an array or an object:

```tsx
col.key("tags", {
  label: "Tags",
  renderCell: (tags) => <TagList tags={tags} />,
  exportValue: (tags) => tags.join("; "),
});
```

A column object you write by hand, without `columns<T>()`, is left out of the file unless it has an `exportValue`.

Text that starts with `=`, `+`, `-`, `@`, a tab or a line break gets a leading `'`, so a spreadsheet does not run it as a formula. The same goes for `=`, `+`, `-` or `@` after a semicolon or a line break inside the text.

Fields are separated by commas. Where the computer's regional settings use a decimal comma, as in France and Spain, Excel may open the file with each row in one column. Import it there with **Data > From Text/CSV** and choose the comma as the delimiter. Decimals are written with a point, so give those columns their type there with an English locale.
