# 26. The table can show one page that a server sorted and counted

Status: accepted
Date recorded: 2026-12-27

## Context

`DataTable` filters, sorts and slices the rows it is given, and counts them. A host with a million rows had to load them all.

## Decision

`DataTable` takes an optional `server={{ rowCount, page, pageSize }}`, with every field required. With it, `rows` is one page, and the table stops filtering, sorting and slicing together. `rowCount` is the total after the server's search and filters, and `page` and `pageSize` say which page the rows are. Those two can differ from what `state` asked for.

The host fetches, cancels and retries. It learns what to ask for from the `TableState` it already holds, so there is no new callback.

The lists of a value filter are a prop of their own, `filterValues`, an array of entries that each name a column, as record 22 keeps the filters themselves. Only a value-filtered column needs one. They are not on the column, because a new column array rebuilds everything keyed on it, the sort cache of record 9 included.

What was asked for shows at once: the page number, the page size, the sort arrows and the filter buttons. What describes the rows waits for them: their numbers, the total and the announcements. Until then the old rows stay, marked busy as in record 9, or the `loading` label shows if the last answer was empty. `onSortSettled` is called when loading ends without an error, and when the sorts change with nothing loading. A failure replaces the table, and focus that was in the table or its page controls moves to the retry button when the host passes `onRetry`.

## Consequences

The host has to derive `loading` during render. Set in an effect, it arrives after the table's own effect has run, and the sort report of record 11 comes too early.

Clamping a page past the end moves to the server. The table shows the page the server names and leaves `state.page` alone.

A `"values"` column without a list loses its filter section. A filter already set on it keeps the button that clears it.

While a page loads after a search, the page count is still the old one, and the page number stops at its last page.

If rows are deleted between two requests, an answer can take away the page button that was pressed, and focus goes to the body. That is accepted, since it needs the data to shrink to a page or less at that moment.

The table shows the rows in whatever order they arrive, so if the server sorts wrongly, the table looks wrong. The server also has to apply the three sorts of record 24.

`server`, `filterValues`, `ServerMode` and `ColumnFilterValues` are part of the package's public contract under record 12, so renaming or removing one is a major release.

## Refused

A flag per feature. Rows filtered in the browser and paged on the server match neither side's count.

A fetcher inside the table, which would bring its own rules for caching, canceling and retrying, and hosts already have theirs.

A total the server does not know. The caption, the page status and the last-page button all need a number.

Loading a filter's list when its section opens.

An error shown above the old rows instead of in place of the table.

The last three can be added later.

This extends records 9, 12, 22 and 24.
