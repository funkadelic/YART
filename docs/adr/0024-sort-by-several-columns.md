# 24. A table sorts by up to three columns, and names the first to assistive technology

Status: accepted
Date recorded: 2026-12-26

## Context

One sort cannot order cities by country and then by population within each. The ARIA 1.2 specification limits how a second sort can be marked up: "For each table or grid, authors SHOULD apply aria-sort to only one header at a time."

## Decision

`TableState` keeps `sortColumnId` and `sortDirection` as the first sort and gains an optional `thenSortBy`, an array of `{ columnId, direction }` for the ones that break its ties. One rule, `effectiveSorts`, keeps known columns, once each and at most three, and nothing without a first sort. The render, the address parse and the address write all go through it, as they do through `activeFilters` in record 22. The write has no column list, so there every id counts as known.

A `sorts` action takes the whole next list, returns to page 1 and marks the table as sorted. A `sort` action, which is a plain click, drops the later sorts: the first column goes on through its cycle, and any other column starts ascending.

Shift+click on a header adds the column ascending, then turns it descending, then removes it. Removing the first sort promotes the second. With three sorts on, adding a fourth does nothing. A press of Shift+Enter arrives as the same click.

A Shift+click has no touch equivalent and nothing on screen says it exists, so a Sort control holds up to three rows of a native column select and a native direction select. One empty row follows the last sort until there are three or every column has one, a column chosen in one row is left out of the others, and choosing None removes the last row. None is disabled on a row with a sort after it, since stepping a closed select onto it with the arrow keys would move the later sort up and lose the order. The rows are keyed by position, so the select that changed keeps the focus.

`aria-sort` goes on the first sorted header only. The table caption and the live region state the whole order. Each sorted header shows its position while there are several, hidden from assistive technology, so the button keeps its column's name.

A package consumer opts in by passing `onSortsChange` and a `sorts` label group. Without both, the table ignores `thenSortBy`, since it could not describe a second sort, and a Shift+click is a plain click. The label entries for several sorts take the list of column labels and directions, so each language builds its own sentence.

The address repeats the `sort` key in order, `?sort=country&sort=-population`. A value naming no column and a repeated column are dropped, and the first three of the rest are kept. `onSortSettled` reports `thenSortBy` as a third argument, and the demo holds the address until every sort is on screen, as record 11 describes.

The comparator tries each key in turn and ends on the identity tiebreak, so the order stays total. The cache of record 9 is still keyed on the first column and its direction. Its entry also records the later keys, and a lookup needs them all to match.

## Consequences

A column and direction keep one stored order, whatever follows them. Adding or changing a later sort replaces it, so going back to the single sort sorts again. Over more than 5,000 rows that pass runs across frames.

A consumer with an exhaustive `switch` over `TableAction` gets a type error from the `sorts` member.

`parseTableState` reads every `sort` value whether or not the table shows the later ones. A table that has not opted in opens a two-sort link sorted by the first alone, and keeps both in the address until a header click.

A link whose first `sort` value names no column is sorted by the next one.

A sort on a hidden column still applies, and the caption and the Sort control name it.

Where the arrow keys change a closed select, each step sorts, and the next one cancels a pass still running.

The table cancels the default action of a Shift+press on a header button, so the press does not extend a text selection, and gives the button the focus that cancelling takes away. Chromium selects nothing on such a press either way. Firefox and Safari are untested.

CI tests the feature in Chromium, and `e2e/latency.spec.ts` holds a cold two-key sort of the 50,250 cities to the budgets of a cold single sort. Screen readers and touch devices are untested.

## Refused

`aria-sort` on every sorted header, which the specification advises against.

A position or a direction in the header button's name, which would change the name of the control on every press.

A stored order for every list of keys, since each entry holds two arrays the size of the collection.

This extends records 2, 9, 11 and 22.
