# 23. Column widths are a prop of their own, one list per layout

Status: accepted
Date recorded: 2026-12-26

## Context

A reader cannot widen a column to read it. The two layouts size columns differently: above 768px the table is `table-layout: fixed` and fills its container, and at 768px and below it is `auto` and scrolls sideways. A width right in one is wrong in the other. A drag alone leaves out the keyboard and anyone who cannot drag.

## Decision

`DataTable` takes a controlled `columnWidths` prop with an `onColumnWidthsChange` callback, apart from the view state and never in the address, since a width suits a screen and not a link. It holds one list per layout: `wide`, a `share` in percent for each column, and `narrow`, a `size` in CSS pixels. Both are arrays and not records, as in record 22.

The table checks every entry and ignores what it cannot use. A share of 0, like any value outside the range, counts as no share, because the minimum stops a resize and not the rendering, and a column drawn at 0px could not be read.

Above 768px the next column gives up the space, and the last trades with the one before it. The table keeps its width, so the clipped wrapper of record 21 stays as it is. A resize stops when either of the two columns reaches 6rem.

A panel of native range inputs, at every width, is the route for the keyboard and for a single click. Above 768px every header edge but the last also has a drag handle. The handle is for the pointer, is hidden from assistive technology, never appears without the panel, and reports once on release. One button resets the layout on screen.

A reader's share replaces `Column.width`, and a reset brings it back. Record 8 keeps that field for a virtualizer, which can still read it. The column objects are never rebuilt, so the sort cache of record 9 stays.

A package consumer opts in by passing `onColumnWidthsChange` and a `columnWidths` label group. The package stores nothing. The demo keeps one browser storage key per dataset.

## Consequences

A share saved in a wide window can render under 6rem in a narrower one, because CSS has no minimum for a column of a fixed table, and holding one in script would mean rendering on every window resize. A column already under the minimum cannot be made narrower.

A hidden column keeps its share of the table through a resize of the others, which puts every stored share on one scale of 100.

Above 768px, in a table narrower than 6rem per column whose columns are even, no slider or handle can move anything.

Above 768px, a long word in a resizable table breaks inside its cell, including in a table nested there.

At 768px and below no column gets narrower than its content, and a column can end up wider than its size when the table has spare room. The pinned column has no slider, because its cap wins over a size.

A header in a narrow column can wrap past the two lines the sticky header allows for.

The drag handle is 16px wide, under the 24px of WCAG 2.5.8 (Target Size). Each slider spans the panel and is at least 24px tall. The e2e tests check both sides against 24px in Chromium, and the height was also measured in Firefox on a test page. Without the table's one line of styling it would be 16px in Chromium and 20px in Firefox.

The handle relies on the criterion's exception for a function that a different control on the same page offers, and this repo reads the slider as that control. No auditor has confirmed that reading. The record does not claim the spacing exception, because a number column's sort button can sit within the 24px circle around the handle, or the exception for sizes set by the browser, because the table sets the slider's height.

The slider's size and hit area in Safari are unverified.

CI tests the feature in Chromium. Firefox was measured only on test pages built from the stylesheets. Safari, touch devices and screen readers are untested.

## Refused

Widths in the address, because a link opens on screens the sender never saw.

A table that grows and scrolls when a column widens, because a wrapper that scrolls above 768px would undo record 21.

Arrow keys on a focusable separator, which would add a tab stop per column for what the sliders already do.

Fitting a column to its content on a double-click. It is a separate feature.

CSS `min()` and `max()` floors, which a fixed table ignores.

This extends records 2, 8, 20 and 21.
