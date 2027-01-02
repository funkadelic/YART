# Demo features

What the three demo pages do: [cities](https://funkadelic.github.io/YART/), [films](https://funkadelic.github.io/YART/movies.html) and [server mode](https://funkadelic.github.io/YART/server.html). Everything here holds for all three unless a line names a page, and [Server mode](#server-mode) says what that page adds. The view also lives in the address, which [Shareable links](../guide/shareable-links.md) covers.

## Search

- Search cities by city name, ascii name, country name, or country code
- The Capital column is rendered but not searched, because a cell holds only an upstream classification code, `primary`, `admin`, or `minor`, or nothing. Its column filter picks among those four
- Search films by title only, so a director or genre a user types matches nothing
- Empty state when a search or a filter matches nothing
- A failed dataset load replaces the table with the message and a retry control
- Search is debounced by 150ms after the last keystroke, using a hand-rolled `useDebouncedCallback` hook rather than a utility library

## Sorting

- Click any column header to sort
- Each column cycles through ascending, descending, and unsorted
- Shift+click a header, or press Shift+Enter on it, to sort by up to three columns. With two or three sorts, each sorted header shows its place in the order
- The Sort menu above the table does the same with a column and a direction select per sort, for anyone who cannot Shift+click
- Sorting resets to the first page so results are never skipped
- Sort state is announced to screen readers through a live region

## Pagination

- Page size defaults to 10 and can be changed at runtime
- Previous and next navigation, plus jumps to the first and last page
- Page size changes reset to the first page

## Menus above the table

- Filters, Sort and Columns sit in one row with the search box, or under it on a phone, and each opens over the table without moving it. The films page has no Filters menu
- The Filters and Sort buttons show how many filters or sorts are on
- Escape closes a menu and returns focus to its button. A click outside closes it too, and so does tabbing out

## Column visibility

- The Columns menu shows and hides each column
- At least one column always stays, because the box of the last visible one is disabled
- Hiding a column changes no rows, so the page and the sort stay as they were, even a sort on the hidden column

## Column filters

- On the cities page, Country and Capital filter by a list of their values, and Population by a minimum and a maximum, each in its own "Filter by" section of the Filters menu
- Each filter that is on has a button under the menus that names its values and clears it, even while its column is hidden. "Clear all filters" appears once two are on
- Values within one list are alternatives, filters on different columns all have to match, and both combine with the search
- The lists hold the values in the rows the search matched. A chosen value the search left out stays listed, so it can be unchecked
- The films page has no column filters. The server page filters films by year and runtime, as [Server mode](#server-mode) describes

## Download

- On the cities and films pages, the download button beside the menus saves every row that matches the search and the filters, not only the page on screen, in the sorted order and without the hidden columns
- The file holds plain values: a population has no separators, and a runtime is a number of minutes
- It uses commas. Excel set to French or Spanish regional settings may show each row in one column, and importing the file from its Data tab fixes that
- The button is disabled while nothing matches, and until a new search, filter or sort is on screen. The server page has no button, because it holds one page of films at a time

## Column widths

- The Columns menu holds a width slider for each shown column, and a button that resets them. Above 768px a single shown column gets no slider, and at 768px and below a pinned first column gets none
- Above 768px a column can also be resized by dragging its edge in the header. The next column gives up the space, so the table keeps its width, and the last column's slider trades with the one before it. A resize stops when either column reaches 6rem
- At 768px and below there is no drag. Each slider sets a width in pixels, and a column gets no narrower than its content
- The two layouts keep separate widths, and the reset clears only the one on screen
- Each page remembers its widths in this browser, apart from the other pages, and keeps them out of the address. A change shows in other open tabs of the same page

## Server mode

The server page shows the films one page at a time. A mock server in the browser, running on MSW's service worker, does the searching, filtering, sorting and paging, and the table shows what it answers.

- The address changes as soon as a search, sort, page or filter is asked for, before the rows arrive
- While a page is on its way the old rows stay, dimmed, and the table's controls keep working. A newer request cancels the older one
- Two filters exist only here. Year is a list of the years among the films the search matched, sent by the server, and Runtime takes a minimum and a maximum. A film with no runtime is in no range
- As on the other two pages, the header row stays in view on a wide screen and the first column stays pinned on a narrow one
- The "Mock server" controls above the table set how the server behaves. "Response delay" is 0, 400, 1,000 or 3,000 ms, and starts at 400 ms
- "Fail the next request" makes every attempt of the next request fail. The page retries three times, after 500, 1,000 and 2,000 ms, then shows the error and "Try again" in place of the table, and "Try again" succeeds
- A request with no answer after 15 seconds counts as failed and is retried the same way, and a mock server that has not started after a minute shows the error without a retry. If it still has not started, "Try again" reloads the page and keeps the view
- The fail button stays pressed until a request has failed, and can't be turned off while one is carrying the failure. Before a request takes it, or if that request is canceled and nothing replaces it, pressing the button again turns it off
- "Retries" and "Canceled requests", under the same heading, count both since the page was opened

## Theming

- Light, dark, and system, chosen from a three-way control in the header
- System follows the operating system setting and changes with it, with no reload
- An explicit choice survives a reload and follows into the other open tabs
- The theme is resolved before the first paint, so no wrong-theme frame is ever shown
- Both themes are generated by [Style Dictionary](https://styledictionary.com/) from [DTCG](https://www.designtokens.org/) design tokens in `tokens/`
