# Features

What the two demo pages do. Everything here holds for both, except column filters, which only the cities page has. To build the same with the package, see the [usage guide](usage.md).

## Search

- Search cities by city name, ascii name, country name, or country code
- The Capital column is rendered but not searched, because a cell holds only an upstream classification code, `primary`, `admin`, or `minor`, or nothing. Its column filter picks among those four
- Search films by title only, so a director or genre a reader types matches nothing
- Empty state when a search or a filter matches nothing
- A failed dataset load replaces the table with the message and a retry control
- Search is debounced by 150ms after the last keystroke, using a hand-rolled `useDebouncedCallback` hook rather than a utility library

## Sorting

- Click any column header to sort
- Each column cycles through ascending, descending, and unsorted
- Shift+click a header, or press Shift+Enter on it, to sort by up to three columns. With two or three sorts, each sorted header shows its place in the order
- A Sort control above the table does the same with a column and a direction select per sort, for anyone who cannot Shift+click
- Sorting resets to the first page so results are never skipped
- Sort state is announced to screen readers through a live region

## Pagination

- Page size defaults to 10 and can be changed at runtime
- Previous and next navigation, plus jumps to the first and last page
- Page size changes reset to the first page

## Column visibility

- A Columns control above the table shows and hides each column
- At least one column always stays, because the box of the last visible one is disabled
- Hiding a column changes no rows, so the page and the sort stay as they were, even a sort on the hidden column

## Column filters

- On the cities page, Country and Capital filter by a list of their values, and Population by a minimum and a maximum, each behind its own "Filter by" control above the table
- Each filter that is on has a button beside the controls that names its values and clears it, whether its list is closed or its column hidden. "Clear all filters" appears once two are on
- Values within one list are alternatives, filters on different columns all have to match, and both combine with the search
- The lists hold the values in the rows the search matched. A chosen value the search left out stays listed, so it can be unchecked
- The films page has no column filters

## Column widths

- A Column widths control above the table holds a slider for each shown column, and a button that resets them. Above 768px a single shown column gets no slider, and at 768px and below a pinned first column gets none
- Above 768px a column can also be resized by dragging its edge in the header. The next column gives up the space, so the table keeps its width, and the last column's slider trades with the one before it. A resize stops when either column reaches 6rem
- At 768px and below there is no drag. Each slider sets a width in pixels, and a column gets no narrower than its content
- The two layouts keep separate widths, and the reset clears only the one on screen
- Both pages remember the widths in this browser, separately for each dataset, and keep them out of the address

## Shareable links

- The search term, the sort, the page, the page size, the hidden columns and the column filters all live in the query string, so a view can be copied out of the address bar and reopened as itself
- Five fixed keys: `q`, `sort`, `page`, `size`, and `hide`. A descending sort is the column id behind a hyphen, so `?sort=-population` is population, largest first. `sort` repeats once per sort, the first sort first, as in `?sort=country&sort=-population`. `hide` repeats once per hidden column, as in `?hide=capital&hide=countryIso3`
- A filter's key is `filter.` and the column id, once per chosen value or bound, as in `/?filter.country=Japan&filter.population=min.1000000`. A range takes `min.` and `max.` values under one key, and the blank capital is an empty value, `?filter.capital=`
- A value equal to its default is left out, so the plain view is a bare path
- One address is one view, per resolved locale: the query string carries the search term, the sorts, the page, the page size, the hidden columns and the column filters, and the resolved locale is deliberately not among them, so two readers opening the same link see the same rows in the order and the number format their own locale produces. Putting the locale in the address would force the sender's language on the recipient and would make the locale part of the table's view state
- Every parameter is validated on its own and falls back on its own, so `?page=0&size=25` still opens at 25 rows a page
- Written with `replaceState` rather than `pushState`, so one Back press leaves the site instead of walking back through positions nobody asked to record
- Parameters the app does not own, a tracking tag for instance, survive the write untouched

## Theming

- Light, dark, and system, chosen from a three-way control in the header
- System follows the operating system setting and changes with it, with no reload
- An explicit choice survives a reload and follows into the other open tabs
- The theme is resolved before the first paint, so no wrong-theme frame is ever shown
- Both themes are generated by [Style Dictionary](https://styledictionary.com/) from [DTCG](https://www.designtokens.org/) design tokens in `tokens/`

## Accessibility

- Sorting is a real button inside each column header, so Enter and Space work without a mouse, and the button is named for its column alone so a press does not re-announce the whole control
- Icons are hidden from assistive technology, since the header text already carries the meaning
- Live regions announce sort changes and result counts
- With several sorts, `aria-sort` sits on the first sorted header alone, which is what the ARIA specification asks for. The table caption and the sort announcement state the whole order, and the position number in a header is hidden from assistive technology, so the button keeps its column's name
- The Sort control is made of labeled native selects
- Each row reports its position in the whole result set rather than its position on the page
- While columns are hidden, the table reports its full column count and each cell its place in it
- Under forced colors the borders, the focus ring and the chosen theme segment are repainted from the reader's own palette
- The table scrolls horizontally on narrow viewports instead of overflowing, and becomes a named tab stop there so keyboard users can scroll it
- With `pinFirstColumn`, the first visible column stays in view during that sideways scroll. It takes at most 45% of the table's width, and long names wrap inside it. When keyboard focus lands on a control hidden behind it, the table scrolls sideways to show the control and the page stays put
- With `stickyHeader`, on screens wider than 768px the header row stays in view while the page scrolls, unless a wrapper around the table clips or scrolls on its own. A link or form control tabbed to inside a cell scrolls clear of a header up to two lines tall
- Column widths have native sliders, each named for its column, that do everything the drag does. The drag handle is hidden from assistive technology and adds no tab stop
- The theme control is three native radios, so the arrow keys move between them and the whole group is a single tab stop
- Every foreground and background pair is checked against the WCAG contrast ratio in both themes, computed from the shipped stylesheet rather than from a copy of it

CI sweeps the running app in a real browser on code changes, failing on any violation of a set of automated rules in the loading, failed, empty, sorted and paged views, with the column control open, with the width control open, with a filter on and its controls open, with two sorts and the sort control open, both themes, a right-to-left reading direction, and a narrow screen. It runs in a real browser because measuring contrast needs a layout engine. Automated rules cannot establish conformance, so the sweep catches regressions rather than proving the list above.

## Internationalization

### What ships

- Four catalogs: English, Spanish, French, and a right-to-left pseudo-locale. The pseudo-locale is readable English, padded and wrapped in direction marks. It ships so the direction and the truncation can be tested, because the other three all read left to right
- A language picker in the header, offering the machine's own preference first and then each catalog named in its own language, so a reader who cannot read the interface in front of them can still find their own
- Every reader-facing string comes from a catalog, the failure messages and the license attribution included. One key union is derived from the base catalog, so a missing or misspelled key fails the type check rather than rendering at runtime
- The document's language and direction follow the resolved locale, and both are stamped before the first paint, so no wrong-language and no wrong-direction frame is ever shown
- Collation and number formatting follow it too: the city name column sorts by the reader's own language rules, with numbers inside names sorted by value, and the population column is grouped the way that language groups digits
- Direction-dependent geometry is written on the inline axis, so one stylesheet serves both directions

### What stays in the source language

City and country names stay in their source form in every locale. The dataset carries a name and an ascii name and nothing else, so a reader of the French interface still reads the English country name. Translating them would need a translated column and a regenerated asset, which is a data pipeline rather than an internationalization change.

Film, director, genre and country names stay in their source form in every locale. The query asks for English labels and nothing else, so a reader of the French interface still reads the English genre name. Translating them would need a translated label per property and a regenerated asset, which is a data pipeline rather than an internationalization change.

The static head of the document stays in the base language too. Its title, its description, its two social strings and its no-script paragraph are all served before any module can run, and no catalog can reach them without script.
