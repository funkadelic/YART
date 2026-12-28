# Accessibility

- Sorting is a real button inside each column header, so Enter and Space work without a mouse, and the button is named for its column alone so a press does not re-announce the whole control
- Icons are hidden from assistive technology, since the header text already carries the meaning
- Live regions announce sort changes and result counts
- While a page from a server is on its way, the table is marked busy and both announcements wait for the rows. One that comes back unchanged leaves its live region as it was, so paging does not write the count again
- When a page from a server fails while focus is in the table or its page controls, focus moves to the "Try again" button. On the server page, pressing it puts focus in the search box, since the button goes away
- The server page's "Fail the next request" is a toggle button. While a request carries the failure it is marked `aria-disabled` rather than disabled, so focus stays on it
- The server page announces each retry, since the table itself only reads as busy. The count of canceled requests is shown but not announced, because slow typing in the search box can cancel one at every key
- With several sorts, `aria-sort` sits on the first sorted header alone, which is what the ARIA specification asks for. The table caption and the sort announcement state the whole order, and the position number in a header is hidden from assistive technology, so the button keeps its column's name
- The Filters, Sort and Columns menus are native `details` elements. Escape closes one and returns focus to its button, and it closes when keyboard focus leaves it. Inside Filters each column is a section of its own, closed until opened, so the values of a closed one are not in the Tab order
- The button that clears a filter is named by a sentence containing the text it shows. Pressing it moves focus to the Filters button, since the pressed one goes away
- The Sort menu is made of labeled native selects
- Each row reports its position in the whole result set rather than its position on the page
- While columns are hidden, the table reports its full column count and each cell its place in it
- Under forced colors the borders, the focus ring and the chosen theme segment are repainted from the user's own palette
- The table scrolls horizontally on narrow viewports instead of overflowing, and becomes a named tab stop there so keyboard users can scroll it
- With `pinFirstColumn`, the first visible column stays in view during that sideways scroll. It takes at most 45% of the table's visible width, and long names wrap inside it. When keyboard focus lands on a control hidden behind it, the table scrolls sideways to show the control and the page stays put
- With `stickyHeader`, on screens wider than 768px the header row stays in view while the page scrolls, unless a wrapper around the table clips or scrolls on its own. A link or form control tabbed to inside a cell scrolls clear of a header up to two lines tall
- Column widths have native sliders, each named for its column, that do everything the drag does. The drag handle is hidden from assistive technology and adds no tab stop
- The theme control is three native radios, so the arrow keys move between them and the whole group is a single tab stop
- Text and background colors are held to the WCAG contrast ratio in both themes. Most pairs are computed from the shipped stylesheet, and the browser sweep below measures the other four

On code changes, CI checks the running app against a set of automated rules in a real browser, because measuring contrast needs a layout engine. Any violation fails the build. The sweep covers:

- the loading, failed, empty, sorted and paged views
- a hidden column, a changed width, a filter and two sorts, each with its menu open
- on the server page, a filter by year, a page on its way over the old rows, and a failed page with its retry button
- the buttons that clear a filter
- both themes and a right-to-left reading direction
- a narrow screen, where the contrast rule is off

With a menu open, the contrast rule cannot decide the text its panel lies over, so the sweeps with every menu closed cover that text. The rule is also off for the menu open right to left.

Automated rules cannot establish conformance, so the sweep catches regressions but does not prove the list above.
