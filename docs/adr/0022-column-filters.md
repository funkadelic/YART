# 22. Column filters run in the table and travel in the address

Status: accepted
Date recorded: 2026-12-25

## Context

One search box cannot ask for a country and a population at once, and search leaves the Capital column out, so nothing else reaches it.

## Decision

`DataTable` filters from what each column declares, as it does for sorting, and before the sort. A column takes `filter: "values"` or `filter: "range"`, and the builder fuses its accessor in.

The filters are view state. `TableState` carries an optional `filters` array, one entry per column, holding either a list of values or a minimum and a maximum. It is an array and not a record, so an id such as `__proto__` is only a string. Values within one list are alternatives, filters on different columns all have to match, and both bounds are inclusive. A `filters` action takes the whole next list and returns to page 1.

One rule, `activeFilters`, keeps at most one filter per column, in column order, of the kind the column declares, with a value or a finite bound. The render, the address parse and the address write all go through it.

The address key is `filter.` followed by the column id, repeated once per value, or once per bound as `min.` or `max.` and the number: `/?filter.country=Japan&filter.population=min.1000000`. A blank value is an empty value. Values are written once each in code-unit order, so one view has one address.

`parseTableState` and `serializeTableState` take the columns as an optional last argument. Only a caller that passes them has filters read and written, and only for that caller is every key opening with `filter.` owned. `OWNED_KEYS` could not grow instead, because a host that changes nothing would lose its own `filter.` parameters, and a link could narrow a table that offers no way to clear it.

The lists are built from `rows`, the rows the caller passed, and only when a list is opened.

Each filtered column has its own in-flow `details` element, so with the lists closed nobody tabs through 242 countries to reach Population. A button beside it names what is on and clears it. A package consumer opts in by passing `onFiltersChange` and a `filters` label group.

## Consequences

A host that opts in gives up address keys opening with `filter.`.

The value lists follow the search, so a search that matches nothing leaves only the chosen values to uncheck.

A reversed range is applied as typed and matches nothing. The button beside it names both bounds.

Clearing a filter under a sort can start a cold sort, which runs across frames as record 9 describes.

The main thread still does the filtering. Over the 50,250 cities in Node, one pass takes 1 to 3 ms, and so does listing the 242 countries. A click on a country with the whole list open and the table sorted measured a 48 ms median with the processor slowed fourfold.

The films page declares no filter. Its list columns hold several values per cell, which this does not cover.

## Refused

A key per bare column id, because `q` and `page` are already owned keys and can be column ids.

A range written as `1000000..`, because GitHub and other autolinkers drop trailing dots and a pasted link would lose its bound.

A single panel holding every column's filter, because reaching the last one means tabbing through all the others.

A native multiple select, where a plain click drops the other choices.

A text box for numbers with a parser of its own. `input type="number"` leaves decimal and digit conventions to the browser and reports a plain number. Chromium takes them from its own language, not the page's.

This extends records 2 and 20.
