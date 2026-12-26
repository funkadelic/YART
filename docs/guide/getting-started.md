# Getting started

The table comes in two pieces. `DataTable<T, Id>` renders any collection and holds no state: the sort, the page, the page size, the search term, the hidden columns and the column filters arrive in one `state` object, and every user action comes back out as a callback. The component above it, the container, keeps that object and decides what comes next. In this app the container is `DatasetPage`.

```mermaid
flowchart LR
    container["Container<br/>keeps the state"]
    table["DataTable<br/>keeps no state"]
    action["applyTableAction"]
    container -->|"state, rows, columns, labels"| table
    table -->|"onSortChange, onPageChange, ..."| action
    action -->|"next state"| container
```

Start from the [minimal table](https://github.com/funkadelic/YART#a-minimal-table) in the README, which has the install command and the stylesheet import. The shorter examples in the other guide pages spread its props as `tableProps`.

## Package format

The package is ESM only. Its entry opens with a `"use client"` directive, so a server-component framework treats the table as a client component. That marks every export as client code, the helpers included. In a React Server Components app, call `parseTableState`, `serializeTableState`, `applyTableAction`, `DEFAULT_TABLE_STATE` and the English labels from a client component, not a server one. A TypeScript project whose bundler does not declare CSS imports adds `declare module "*.css";` to a declaration file.

`columns<T>()` takes an `Intl.Collator` that the app builds, so the sort follows whichever language the app picks.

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

Start from `DEFAULT_TABLE_STATE` and move it only through `applyTableAction`, which takes seven actions: `sort`, `sorts`, `page`, `pageSize`, `query`, `hiddenColumns` and `filters`. A `sort` action cycles the same column ascending, descending, unsorted, starts a different column ascending, and drops `thenSortBy`. A `sorts` action takes the whole next list. A `sort`, `sorts`, `pageSize`, `query` or `filters` action returns the table to page 1; `page` and `hiddenColumns` do not.

## What `getRowId` has to guarantee

It does two jobs: it keys the rows for reconciliation, and it breaks ties between equal values in the sort. So no two rows may share an id. If two do, React can reuse one row's DOM for the other, and the tiebreak cannot order the pair.

It returns a string, and the tiebreak compares that string as text, so an id that is really a number has to be padded to sort as one. Unpadded, `"2"` sorts after `"1934976309"`, so the city with id 2 comes after every city it ties with. `cityRowId` pads to ten digits for that reason.

The function itself has to keep one identity across renders, which is why `cityRowId` is declared at module scope. The sort cache and the background sort both key on it, so passing a new function on every render re-sorts the rows each time, and above 5,000 rows it restarts a sort that is still running.
