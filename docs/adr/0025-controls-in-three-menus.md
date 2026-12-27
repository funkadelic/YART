# 25. The table controls are three menus that open over the table

Status: accepted
Date recorded: 2026-12-26

## Context

Records 20, 22, 23 and 24 each added a control in the flow of the page. On the cities page they stacked into four rows holding six buttons before any filter was on, and opening one pushed the table down. With two filters on, the table began 615px down a 390px wide screen.

## Decision

One row holds up to three menus: Filters, Sort and Columns. Columns holds the checkboxes of record 20 and, under a heading, the sliders of record 23. Each is a native `details` element whose panel is placed over the table and mounted only while open, so opening one moves nothing. A button shows how many filters or sorts are on.

This replaces two statements of record 22: that each filtered column has its own in-flow `details` element, and that a single panel for every column's filter is refused. The refusal was about tabbing through 242 countries to reach Population. The Filters panel holds one closed `details` per column, so Population is two Tabs past Country and the reason no longer applies.

The opt-ins of records 20 and 22 to 24 stand. With only one part of Columns opted into, the menu holds that part and takes its label. A table that opts into nothing renders no row.

A filter that is on shows as a button under the row. Its text says what the filter keeps, and its accessible name is the clear sentence of record 22, which contains that text. `FilterLabels` gains `panel`, `values` and `range` for this, all required. Pressing the button moves focus to the Filters menu.

A menu closes on Escape, on a click that neither started nor ended inside it, and when keyboard focus lands outside it. A press closes nothing before its click. A bound typed less than 150 ms ago applies as its fields unmount. A press on a clear button has to drop that bound instead, and closing on `pointerdown` would apply it first. The listeners sit on `window` in the capture phase, because a host that stops propagation would otherwise keep a menu open. They exist only while a menu is open.

Above 768px a panel lines up with its own button. At 768px and below it lines up with the start of the row and is at most as wide.

## Consequences

An open menu covers part of the table, and on a phone the clear buttons too.

A panel has a `z-index` of 2, so a host dropdown that must cover one needs 3 or more. A host wrapper with `overflow: hidden` can cut a panel off.

A caller that builds its own `FilterLabels` gets a type error until it adds the three entries.

The cities table now begins 302px down a 390px wide screen instead of 486px, and 269px down a 1280px one instead of 410px. With two filters on, those are 417px instead of 615px, and 308px instead of 453px.

CI tests the menus in Chromium, with emulated touch. Other engines, real touch devices and screen readers are untested.

## Refused

The same buttons in one row without grouping, which still wrapped to three rows on a phone.

The `popover` attribute. Its light dismiss closes on the release of a press, before the click, which is the order the pending bound rules out. Lining a panel up with its button also needs anchor positioning, which is newer than the browser floor of record 13.

This extends records 20, 23 and 24, and supersedes record 22 in the two statements above.
