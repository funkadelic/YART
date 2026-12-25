# 20. Hidden columns are view state

Status: accepted
Date recorded: 2026-12-25

## Context

A consumer can hide a column by filtering `columns`. If the column filtered out is the sorted one, the sort finds no column and the rows come out unsorted, while the state and the address still name a sort. Record 2 lists the four keys the query string carries, and none of them describes the columns.

## Decision

Hiding is view state. `TableState` carries an optional `hiddenColumnIds`, and `DataTable` always receives the full column array, so the sort and its cache are untouched.

The address carries one `hide` key per hidden column, as in `?hide=capital&hide=countryIso3`. There is no separator, so no id can collide with one. Ids are written once each in code-unit order, so one set of hidden columns has one address.

At least one column stays visible. `effectiveHiddenIds` keeps known ids only and hides none when the list names every column. The address parse and the table render both call it, and the disabled last checkbox shows the same rule.

Hiding a column changes no rows, so the page is kept.

The control is an in-flow `details` element holding one native checkbox per column. A package consumer opts in by passing `onHiddenColumnsChange` and a `columnVisibility` label. Once the rows have arrived it stays in place above an empty result or a failure, so neither closes it.

While columns are hidden, the table carries `aria-colcount` and each header and cell carries `aria-colindex`.

## Consequences

`hide` is a fifth owned key, and a host page may already use that name.

A link that hides columns hides them on a host that offers no control, too.

Opening the control pushes the table down.

The Popover API was refused because the browser floor includes Firefox 120 and the API first ships in Firefox 125. It is worth another look once the floor passes 125.

This extends record 2.
