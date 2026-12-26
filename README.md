# Yet Another React Table (YART)

[![codecov](https://codecov.io/gh/funkadelic/YART/branch/main/graph/badge.svg)](https://codecov.io/gh/funkadelic/YART)
[![CodSpeed](https://img.shields.io/endpoint?url=https://codspeed.io/badge.json)](https://app.codspeed.io/funkadelic/YART?utm_source=badge)

A React and TypeScript single-page app for browsing large datasets in the browser: search, sort, and paginate world cities or films without a table library. The table is also published to npm as `yet-another-react-table`, and this demo consumes it through the same entry.

**[Live demo](https://funkadelic.github.io/YART/)**, published from `main` by the pipeline once every gate passes. A second table over a films dataset is served beside it at **[`movies.html`](https://funkadelic.github.io/YART/movies.html)**, and everything described below holds for both pages except column filters, which only the cities page has. The header links each page to the other.

## Contents

- [Features](#features)
  - [Search](#search)
  - [Sorting](#sorting)
  - [Pagination](#pagination)
  - [Column visibility](#column-visibility)
  - [Column filters](#column-filters)
  - [Column widths](#column-widths)
  - [Shareable links](#shareable-links)
  - [Theming](#theming)
  - [Accessibility](#accessibility)
  - [Internationalization](#internationalization)
    - [What ships](#what-ships)
    - [What stays in the source language](#what-stays-in-the-source-language)
- [Stack](#stack)
- [Browser support](#browser-support)
- [Getting started](#getting-started)
- [Usage](#usage)
  - [Installing](#installing)
  - [Styling](#styling)
  - [A minimal table](#a-minimal-table)
  - [Adding search](#adding-search)
  - [Sorting by several columns](#sorting-by-several-columns)
  - [Hiding columns](#hiding-columns)
  - [Filtering columns](#filtering-columns)
  - [Resizing columns](#resizing-columns)
  - [Labels](#labels)
  - [Props](#props)
  - [Table state](#table-state)
  - [What `getRowId` has to guarantee](#what-getrowid-has-to-guarantee)
  - [Adding a dataset to this app](#adding-a-dataset-to-this-app)
- [Configuring](#configuring)
  - [Columns](#columns)
  - [Sort comparison](#sort-comparison)
  - [Page size options](#page-size-options)
- [Design notes](#design-notes)
  - [Why `columns<T>()` is curried](#why-columnst-is-curried)
  - [Why the column builders follow the locale](#why-the-column-builders-follow-the-locale)
  - [Why label entries take values](#why-label-entries-take-values)
  - [Why every column is sortable](#why-every-column-is-sortable)
  - [Why the container debounces](#why-the-container-debounces)
  - [Why the comparator takes the direction](#why-the-comparator-takes-the-direction)
  - [Why the page is clamped where it is read](#why-the-page-is-clamped-where-it-is-read)
  - [Why nothing reports from production](#why-nothing-reports-from-production)
- [Testing](#testing)
  - [Unit tests](#unit-tests)
  - [Integration tests](#integration-tests)
  - [Code coverage](#code-coverage)
  - [Mutation testing](#mutation-testing)
  - [Visual regression tests](#visual-regression-tests)
  - [Static analysis](#static-analysis)
- [Benchmarks](#benchmarks)
- [Scripts](#scripts)
- [Decisions](#decisions)
- [Notes and next steps](#notes-and-next-steps)
- [License](#license)
- [Data attribution](#data-attribution)

## Features

### Search

- Search cities by city name, ascii name, country name, or country code
- The Capital column is rendered but not searched, because a cell holds only an upstream classification code, `primary`, `admin`, or `minor`, or nothing. Its column filter picks among those four
- Search films by title only, so a director or genre a reader types matches nothing
- Empty state when a search or a filter matches nothing
- A failed dataset load replaces the table with the message and a retry control
- Search is debounced by 150ms after the last keystroke, using a hand-rolled `useDebouncedCallback` hook rather than a utility library

### Sorting

- Click any column header to sort
- Each column cycles through ascending, descending, and unsorted
- Shift+click a header, or press Shift+Enter on it, to sort by up to three columns. With two or three sorts, each sorted header shows its place in the order
- A Sort control above the table does the same with a column and a direction select per sort, for anyone who cannot Shift+click
- Sorting resets to the first page so results are never skipped
- Sort state is announced to screen readers through a live region

### Pagination

- Page size defaults to 10 and can be changed at runtime
- Previous and next navigation, plus jumps to the first and last page
- Page size changes reset to the first page

### Column visibility

- A Columns control above the table shows and hides each column
- At least one column always stays, because the box of the last visible one is disabled
- Hiding a column changes no rows, so the page and the sort stay as they were, even a sort on the hidden column

### Column filters

- On the cities page, Country and Capital filter by a list of their values, and Population by a minimum and a maximum, each behind its own "Filter by" control above the table
- Each filter that is on has a button beside the controls that names its values and clears it, whether its list is closed or its column hidden. "Clear all filters" appears once two are on
- Values within one list are alternatives, filters on different columns all have to match, and both combine with the search
- The lists hold the values in the rows the search matched. A chosen value the search left out stays listed, so it can be unchecked
- The films page has no column filters

### Column widths

- A Column widths control above the table holds a slider for each shown column, and a button that resets them. Above 768px a single shown column gets no slider, and at 768px and below a pinned first column gets none
- Above 768px a column can also be resized by dragging its edge in the header. The next column gives up the space, so the table keeps its width, and the last column's slider trades with the one before it. A resize stops when either column reaches 6rem
- At 768px and below there is no drag. Each slider sets a width in pixels, and a column gets no narrower than its content
- The two layouts keep separate widths, and the reset clears only the one on screen
- Both pages remember the widths in this browser, separately for each dataset, and keep them out of the address

### Shareable links

- The search term, the sort, the page, the page size, the hidden columns and the column filters all live in the query string, so a view can be copied out of the address bar and reopened as itself
- Five fixed keys: `q`, `sort`, `page`, `size`, and `hide`. A descending sort is the column id behind a hyphen, so `?sort=-population` is population, largest first. `sort` repeats once per sort, the first sort first, as in `?sort=country&sort=-population`. `hide` repeats once per hidden column, as in `?hide=capital&hide=countryIso3`
- A filter's key is `filter.` and the column id, once per chosen value or bound, as in `/?filter.country=Japan&filter.population=min.1000000`. A range takes `min.` and `max.` values under one key, and the blank capital is an empty value, `?filter.capital=`
- A value equal to its default is left out, so the plain view is a bare path
- One address is one view, per resolved locale: the query string carries the search term, the sorts, the page, the page size, the hidden columns and the column filters, and the resolved locale is deliberately not among them, so two readers opening the same link see the same rows in the order and the number format their own locale produces. Putting the locale in the address would force the sender's language on the recipient and would make the locale part of the table's view state
- Every parameter is validated on its own and falls back on its own, so `?page=0&size=25` still opens at 25 rows a page
- Written with `replaceState` rather than `pushState`, so one Back press leaves the site instead of walking back through positions nobody asked to record
- Parameters the app does not own, a tracking tag for instance, survive the write untouched

### Theming

- Light, dark, and system, chosen from a three-way control in the header
- System follows the operating system setting and changes with it, with no reload
- An explicit choice survives a reload and follows into the other open tabs
- The theme is resolved before the first paint, so no wrong-theme frame is ever shown
- Both themes are generated by [Style Dictionary](https://styledictionary.com/) from [DTCG](https://www.designtokens.org/) design tokens in `tokens/`

### Accessibility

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

### Internationalization

#### What ships

- Four catalogs: English, Spanish, French, and a right-to-left pseudo-locale. The pseudo-locale is readable English, padded and wrapped in direction marks. It ships so the direction and the truncation can be tested, because the other three all read left to right
- A language picker in the header, offering the machine's own preference first and then each catalog named in its own language, so a reader who cannot read the interface in front of them can still find their own
- Every reader-facing string comes from a catalog, the failure messages and the licence attribution included. One key union is derived from the base catalog, so a missing or misspelled key fails the type check rather than rendering at runtime
- The document's language and direction follow the resolved locale, and both are stamped before the first paint, so no wrong-language and no wrong-direction frame is ever shown
- Collation and number formatting follow it too: the city name column sorts by the reader's own language rules, with numbers inside names sorted by value, and the population column is grouped the way that language groups digits
- Direction-dependent geometry is written on the inline axis, so one stylesheet serves both directions

#### What stays in the source language

City and country names stay in their source form in every locale. The dataset carries a name and an ascii name and nothing else, so a reader of the French interface still reads the English country name. Translating them would need a translated column and a regenerated asset, which is a data pipeline rather than an internationalization change.

Film, director, genre and country names stay in their source form in every locale. The query asks for English labels and nothing else, so a reader of the French interface still reads the English genre name. Translating them would need a translated label per property and a regenerated asset, which is a data pipeline rather than an internationalization change.

The static head of the document stays in the base language too. Its title, its description, its two social strings and its no-script paragraph are all served before any module can run, and no catalog can reach them without script.

## Stack

- [TypeScript](https://www.typescriptlang.org)
- [React](https://reactjs.org)
- [Vite](https://vitejs.dev/)
- [Vitest](https://vitest.dev) and [Testing Library](https://testing-library.com/)
- [Playwright](https://playwright.dev) for the end-to-end suite
- [Sass](https://sass-lang.com/) for the CSS Modules stylesheets
- [Style Dictionary](https://styledictionary.com/) for the design tokens, written in the [DTCG](https://www.designtokens.org/) format
- [axe-core](https://github.com/dequelabs/axe-core) for the accessibility sweeps
- [Chromatic](https://www.chromatic.com/) for the visual regression snapshots
- [Lighthouse](https://developer.chrome.com/docs/lighthouse) for the advisory performance audit
- [CodSpeed](https://codspeed.io/) and [tinybench](https://github.com/tinylibs/tinybench) for the benchmarks
- [ESLint](https://eslint.org/), [Stylelint](https://stylelint.io/), and [Prettier](https://prettier.io/)

## Browser support

The table and the demo support:

- Chrome 123 and above
- Edge 123 and above
- Firefox 120 and above
- Safari 17.5 and above

These are the first versions with native `light-dark()`, which is what lets the table follow the page's color scheme. [Decision record 13](docs/adr/0013-floor-at-native-light-dark.md) has the reasoning.

`BUILD_TARGET` in `vite.shared.ts` is the one place these versions live, shared by the app build and the library build. It names them explicitly instead of taking the bundler default, so a Vite upgrade cannot change which browsers the output targets. Lightning CSS minifies the stylesheet against the same targets, so the array decides both which syntax is lowered and which vendor prefixes the stylesheet gets.

To raise the floor, edit that array and the list above.

## Getting started

Node 24 is required through `devEngines` in `package.json`. npm 10.9 or later checks it and stops `npm ci`, `npm install` and `npm run` on an older runtime; an older npm ignores the field. `.nvmrc` names the version for a version manager to pick up.

```sh
npm ci
npm run dev
```

Then open [http://localhost:5173/](http://localhost:5173/).

The history contains a one-time commit that reformatted every file. Run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once in your clone so `git blame` skips it and keeps pointing at the commit that wrote each line.

## Usage

The table comes in two pieces. `DataTable<T, Id>` renders any collection and holds no state: the sort, the page, the page size, the search term, the hidden columns and the column filters arrive in one `state` object, and every user action comes back out as a callback. The component above it, the container, keeps that object and decides what comes next. In this app the container is `DatasetPage`.

### Installing

```sh
npm install yet-another-react-table
```

React is a peer dependency, at the range the package declares. Import the components and helpers from the package root, and the stylesheet once anywhere in the app:

```tsx
import { DataTable, columns } from "yet-another-react-table";
import "yet-another-react-table/styles.css";
```

The package is ESM only. Its entry opens with a `"use client"` directive, so a server-component framework treats the table as a client component. That marks every export as client code, the helpers included. In a React Server Components app, call `parseTableState`, `serializeTableState`, `applyTableAction`, `DEFAULT_TABLE_STATE` and the English labels from a client component, not a server one. A TypeScript project whose bundler does not declare CSS imports adds `declare module "*.css";` to a declaration file.

`columns<T>()` takes an `Intl.Collator` that the app builds, so the sort follows whichever language the app picks.

### Styling

The table takes every color, spacing, font size and corner radius from CSS custom properties, and those properties are the stable contract. The stylesheet's class names, `yart-<Component>__<class>`, are best-effort and may change in any release, so override through the properties rather than the classes.

| Family    | Properties                                                                                                                                                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Color     | `--yart-color-surface`, `--yart-color-surface-raised`, `--yart-color-surface-hover`, `--yart-color-text`, `--yart-color-text-muted`, `--yart-color-border`, `--yart-color-border-strong`, `--yart-color-rule`, `--yart-color-accent`, `--yart-color-error`, `--yart-color-focus-ring`, `--yart-color-brand`, `--yart-color-brand-contrast` |
| Space     | `--yart-space-1`, `--yart-space-1-5`, `--yart-space-2`, `--yart-space-2-5`, `--yart-space-3`, `--yart-space-4`, `--yart-space-5`, `--yart-space-6`, `--yart-space-8`, `--yart-space-10`, `--yart-space-11`                                                                                                                                 |
| Font size | `--yart-font-size-sm`, `--yart-font-size-base`, `--yart-font-size-lg`, `--yart-font-size-xl`, `--yart-font-size-2xl`                                                                                                                                                                                                                       |
| Radius    | `--yart-radius-sm`, `--yart-radius-md`                                                                                                                                                                                                                                                                                                     |

The defaults live in `@layer yart`, so any unlayered rule overrides one without a specificity contest:

```css
:root {
  --yart-color-accent: #6d28d9;
}
```

Light and dark follow the page's `color-scheme`, set on the root or on any ancestor of the table. There is no attribute to set.

The package handles forced colors mode. Its remap sits outside the layer on `:root:root:root`, so it beats a `:root` override like the one above, or a themed one such as `:root[data-theme="dark"]`, whatever order the stylesheets load in. A host rule more specific than that, or an override set on an element below the root, still wins under forced colors, so a host that writes one should remap it too.

The table draws no focus ring of its own and cancels none, so the browser's or the host's focus style applies. `--yart-color-focus-ring` is there for a host that wants the ring in the table's palette.

With the `stickyHeader` prop, on screens wider than 768px the header row sticks to the top of the window. A host with a fixed header or a dropdown that overlaps the table gives it a `z-index` of 1 or more. A host with a fixed header also sets `--yart-sticky-offset` to that header's height, such as `4rem`. Unset, it is zero. Inside a wrapper with `overflow: hidden`, `auto` or `scroll`, the header follows that wrapper instead of the window, so reset the offset on the wrapper with `--yart-sticky-offset: 0px`. Write zero with its unit, because a unitless `0` removes the room that keeps a focused control clear of the header. [Decision record 21](docs/adr/0021-sticky-header-on-wide-screens.md) has the reasoning.

With the `pinFirstColumn` prop, at 768px and below the first visible column stays in view while the others scroll sideways. A host dropdown that overlaps the table needs a `z-index` of 1 or more there too. Content in another column with a `z-index` of 1 or more paints over the pinned cell in its row, and a menu that also covers the rows below needs 2 or more. When a control inside the table that overlaps the pinned column takes keyboard focus, even on purpose as in a menu that opens backward, the table scrolls back to move it clear. The column takes at most 45% of the table's visible width, and a single word wider than that breaks mid-word.

### A minimal table

```tsx
import { useCallback, useState } from "react";
import {
  DataTable,
  DEFAULT_TABLE_STATE,
  applyTableAction,
  columns,
  englishTableLabels,
  type TableState,
} from "yet-another-react-table";
import "yet-another-react-table/styles.css";

interface Part {
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
}

// Built once at module scope, so the array keeps one identity.
const col = columns<Part>(new Intl.Collator("en-US"));
const PART_COLUMNS = [
  col.key("name", { label: "Part" }),
  col.key("qty", { label: "Quantity", numeric: true }),
  col.accessor("total", (part) => part.qty * part.unitPrice, {
    label: "Total",
    numeric: true,
  }),
];
type PartColumnId = (typeof PART_COLUMNS)[number]["id"];

// Unique per row, and declared at module scope for a stable identity.
const partId = (part: Part) => part.sku;

export function PartsTable({ parts }: { parts: readonly Part[] }) {
  const [state, setState] =
    useState<TableState<PartColumnId>>(DEFAULT_TABLE_STATE);

  const onSortChange = useCallback((columnId: PartColumnId) => {
    setState((s) => applyTableAction(s, { type: "sort", columnId }));
  }, []);
  const onPageChange = useCallback((page: number) => {
    setState((s) => applyTableAction(s, { type: "page", page }));
  }, []);
  const onPageSizeChange = useCallback((pageSize: number) => {
    setState((s) => applyTableAction(s, { type: "pageSize", pageSize }));
  }, []);

  return (
    <DataTable
      rows={parts}
      columns={PART_COLUMNS}
      getRowId={partId}
      state={state}
      onSortChange={onSortChange}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
      loading={false}
      datasetReady
      errorMessage={null}
      labels={englishTableLabels}
    />
  );
}
```

Hold the state with `useState` and turn each callback into the next state with `applyTableAction`. The rows here are a fixed array, so `loading` is false and `datasetReady` is true from the start. Declare the column array and `getRowId` at module scope, or in a `useMemo`, so they keep one identity across renders: the table sorts again whenever either changes.

### Adding search

`DataTable` does not search. Keep the committed term in `state.query`, filter the rows yourself, and pass the result as `rows`. A `query` action also returns the table to page 1.

```tsx
import { useCallback, useMemo, useState } from "react";
import {
  DataTable,
  DEFAULT_TABLE_STATE,
  SearchInput,
  applyTableAction,
  columns,
  englishSearchLabels,
  englishTableLabels,
  type TableState,
} from "yet-another-react-table";

interface Part {
  sku: string;
  name: string;
}

const col = columns<Part>(new Intl.Collator("en-US"));
const PART_COLUMNS = [col.key("name", { label: "Part" })];
type PartColumnId = (typeof PART_COLUMNS)[number]["id"];
const partId = (part: Part) => part.sku;

export function SearchablePartsTable({ parts }: { parts: readonly Part[] }) {
  const [state, setState] =
    useState<TableState<PartColumnId>>(DEFAULT_TABLE_STATE);
  const [term, setTerm] = useState("");

  const handleSearch = useCallback((next: string) => {
    setTerm(next);
    setState((s) => applyTableAction(s, { type: "query", query: next.trim() }));
  }, []);

  const matching = useMemo(() => {
    const needle = state.query.toLowerCase();
    return parts.filter((part) => part.name.toLowerCase().includes(needle));
  }, [parts, state.query]);

  return (
    <>
      <SearchInput
        value={term}
        onChange={handleSearch}
        labels={englishSearchLabels}
      />
      <DataTable
        rows={matching}
        columns={PART_COLUMNS}
        getRowId={partId}
        state={state}
        onSortChange={(columnId) =>
          setState((s) => applyTableAction(s, { type: "sort", columnId }))
        }
        onPageChange={(page) =>
          setState((s) => applyTableAction(s, { type: "page", page }))
        }
        onPageSizeChange={(pageSize) =>
          setState((s) => applyTableAction(s, { type: "pageSize", pageSize }))
        }
        loading={false}
        datasetReady
        errorMessage={null}
        labels={englishTableLabels}
      />
    </>
  );
}
```

`term` is what the box shows and `state.query` is the trimmed term the rows are filtered by. `SearchInput` is optional; any input that dispatches a `query` action works. Over a large collection, delay the `query` action with `useDebouncedCallback`, as `DatasetPage` does at 150 ms.

### Sorting by several columns

Pass `onSortsChange`, turn it into a `sorts` action, and give `labels` a `sorts` group, which `englishTableLabels` already has. Without both, a Shift+click is a plain click, no Sort control renders, and `state.thenSortBy` is ignored.

```tsx
import type { ColumnSort } from "yet-another-react-table";

const onSortsChange = useCallback(
  (sorts: readonly ColumnSort<PartColumnId>[]) => {
    setState((s) => applyTableAction(s, { type: "sorts", sorts }));
  },
  [],
);

<DataTable
  {...tableProps}
  state={state}
  onSortsChange={onSortsChange}
  labels={englishTableLabels}
/>;
```

The first sort stays in `sortColumnId` and `sortDirection`, and `thenSortBy` holds the ones that break its ties. The table sorts by the first three known columns, once each. If the first names no column, the next one takes its place. Nothing sorts while `sortColumnId` or `sortDirection` is null.

Shift+click on a column adds it ascending, then turns it descending, then removes it, and removing the first sort promotes the second. With three sorts on, adding a fourth does nothing. A plain click drops the later sorts. On the first column it goes on through the cycle of ascending, descending and unsorted, and any other column starts ascending.

`parseTableState` and `serializeTableState` carry the later sorts whether or not the table shows them. A table without `onSortsChange` opens a two-sort link sorted by the first column alone, and a caller that writes the address back keeps both until a header click. [Decision record 24](docs/adr/0024-sort-by-several-columns.md) has the reasoning.

### Hiding columns

Pass `onHiddenColumnsChange`, turn it into a `hiddenColumns` action, and give `labels` a `columnVisibility` entry, which `englishTableLabels` already has. Without both the handler and the label, no control renders.

The table applies `state.hiddenColumnIds` with or without the control. `parseTableState` reads `hide` from the address, so if your page has no way to show a column again, leave `hiddenColumnIds` out of the parsed state.

```tsx
const onHiddenColumnsChange = useCallback(
  (hiddenColumnIds: readonly PartColumnId[]) => {
    setState((s) =>
      applyTableAction(s, { type: "hiddenColumns", hiddenColumnIds }),
    );
  },
  [],
);

<DataTable
  {...tableProps}
  state={state}
  onHiddenColumnsChange={onHiddenColumnsChange}
  labels={englishTableLabels}
/>;
```

Keep passing the full `columns` array. The table leaves out the columns listed in `state.hiddenColumnIds`, and filtering out the sorted column yourself drops the sort.

### Filtering columns

Declare `filter` on a column: `"values"` lists its values as checkboxes, and `"range"` takes a minimum and a maximum, on a column whose values are numbers or blank. Then pass `onFiltersChange`, turn it into a `filters` action, and give `labels` a `filters` group, which `englishTableLabels` already has. A control renders only when all three are there. The package root also exports the `ColumnFilter` type the handler takes.

```tsx
// A builder of its own, since one builder issues each id once.
const col = columns<Part>(new Intl.Collator("en-US"));
const PART_COLUMNS = [
  col.key("name", { label: "Part", filter: "values" }),
  col.key("qty", { label: "Quantity", numeric: true, filter: "range" }),
];
type PartColumnId = (typeof PART_COLUMNS)[number]["id"];
const COLUMN_IDS = PART_COLUMNS.map((column) => column.id);

const onFiltersChange = useCallback(
  (filters: readonly ColumnFilter<PartColumnId>[]) => {
    setState((s) => applyTableAction(s, { type: "filters", filters }));
  },
  [],
);

<DataTable
  {...tableProps}
  columns={PART_COLUMNS}
  state={state}
  onFiltersChange={onFiltersChange}
  labels={englishTableLabels}
/>;

// To carry filters in the address, pass the columns last to both functions.
parseTableState(window.location.search, COLUMN_IDS, PART_COLUMNS);
serializeTableState(state, window.location.search, PART_COLUMNS);
```

The table applies `state.filters` with or without the controls, before it sorts. The lists are built from `rows`, so they follow your search, and they show the accessor's value, not what `renderCell` draws. Bounds are inclusive, and a row with a blank value is in no range. Keep the same `state.filters` array between changes, as `applyTableAction` does, because a new one filters and sorts again. `englishTableLabels.emptyAnnouncement` mentions only the search, so override it if a filter can empty your table.

Without the last argument, filters are neither read from the address nor written to it, and a `filter.` parameter of your own is carried through. With it, every key opening with `filter.` belongs to the table. Pass it to both functions or neither: with it on the parse alone, a filter the reader has cleared stays in the address, and with it on the write alone, a link's filters are removed unread. If your page shows no filter controls, leave it out. Otherwise a link could filter the table with no way for the reader to undo it.

### Resizing columns

Pass `onColumnWidthsChange` and give `labels` a `columnWidths` group, which `englishTableLabels` already has. Without both, no width control or drag handle renders. Hold the value with `useState` and pass the setter as the callback, which receives the whole next value. The package root exports its type, `ColumnWidths`, with `ColumnShare` and `ColumnSize` for the entries.

```tsx
const [columnWidths, setColumnWidths] = useState<ColumnWidths<PartColumnId>>({
  wide: [],
  narrow: [],
});

<DataTable
  {...tableProps}
  columnWidths={columnWidths}
  onColumnWidthsChange={setColumnWidths}
  labels={englishTableLabels}
/>;
```

Both lists are required, and neither applies to the other's layout. `wide` holds a `share` per column, a percentage of the table from 0 to 100, drawn above 768px. `narrow` holds a `size` per column in CSS pixels, drawn at 768px and below.

The table ignores an entry for a column it does not have, a second entry for the same column, and a number it cannot use. A share of 0, like any value outside the range, counts as no share, and a size has to be finite and above 0. Once one shown column has a share, the table gives each column without one the average and scales them all to add up to 100. A column pinned with `pinFirstColumn` takes no size.

The table draws `columnWidths` with or without the controls and stores nothing, so saving it is your job. The callback runs on every step of a slider, and once when a drag is released.

### Labels

The package exports English copy for both components, `englishTableLabels` and `englishSearchLabels`. It names no dataset, so spread it and override the entries that need your wording:

```tsx
import {
  englishTableLabels,
  type DataTableLabels,
} from "yet-another-react-table";

const PART_LABELS: DataTableLabels = {
  ...englishTableLabels,
  empty: "No parts match the search.",
  pagination: { ...englishTableLabels.pagination, pageSize: "Parts per page" },
};
```

`DataTable` renders no text of its own. Every string comes from the `labels` prop. An entry that includes a number or a column name is a function, so each language can build the sentence its own way.

| Entry                     | Type                                 | Where it appears                                                                                   |
| ------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `loading`                 | `string`                             | In place of the table until the rows have arrived once                                             |
| `empty`                   | `string`                             | In place of the table when the search or a filter matches nothing                                  |
| `emptyAnnouncement`       | `string`                             | Announced by the results live region for that same empty result                                    |
| `results`                 | `(shown, total) => string`           | The results region: rows on this page out of rows matched                                          |
| `caption`                 | `(total, sortSummary) => string`     | The table caption; `sortSummary` is the output of the next two entries                             |
| `unsorted`                | `string`                             | Passed to `caption` while no column is sorted                                                      |
| `sortSummary`             | `(columnLabel, direction) => string` | Passed to `caption` while a column is sorted                                                       |
| `sortedAnnouncement`      | `(columnLabel, direction) => string` | Announced after a column is sorted                                                                 |
| `sortClearedAnnouncement` | `string`                             | Announced after a sort is removed                                                                  |
| `error`                   | `(message) => string`                | The error alert, wrapping the `errorMessage` prop                                                  |
| `retry`                   | `string`                             | The retry button, shown when `onRetry` is passed                                                   |
| `columnVisibility`        | `string`                             | Optional. The name of the column control, shown when `onHiddenColumnsChange` is passed             |
| `filters`                 | `FilterLabels`                       | Optional. The filter controls' strings, below; the controls render only with `onFiltersChange` too |
| `columnWidths`            | `ColumnWidthLabels`                  | Optional. The width controls' strings, below; they render only with `onColumnWidthsChange` too     |
| `sorts`                   | `SortLabels`                         | Optional. The strings for several sorts, below; used only with `onSortsChange` too                 |
| `pagination`              | `PaginationLabels`                   | The page controls, below                                                                           |

`FilterLabels`:

| Entry                | Type                                | Where it appears                                             |
| -------------------- | ----------------------------------- | ------------------------------------------------------------ |
| `control`            | `(columnLabel) => string`           | The name of each column's filter control                     |
| `find`               | `string`                            | The box that narrows a list of more than ten values          |
| `blank`              | `string`                            | Stands for the empty value in a list and on its clear button |
| `minimum`, `maximum` | `string`                            | The names of a range's two number boxes                      |
| `clearValues`        | `(columnLabel, values) => string`   | The button that names the chosen values and clears them      |
| `clearRange`         | `(columnLabel, min, max) => string` | The same for a range; a bound that is not set is `undefined` |
| `clearAll`           | `string`                            | The button shown once two filters are on                     |

`ColumnWidthLabels`:

| Entry     | Type                      | Where it appears                                       |
| --------- | ------------------------- | ------------------------------------------------------ |
| `control` | `string`                  | The name of the width control                          |
| `width`   | `(columnLabel) => string` | The name of each column's slider                       |
| `share`   | `(percent) => string`     | A slider's value above 768px, for assistive technology |
| `size`    | `(pixels) => string`      | The same at 768px and below                            |
| `reset`   | `string`                  | The button that resets the layout on screen            |

`SortLabels`:

| Entry                     | Type                   | Where it appears                                                    |
| ------------------------- | ---------------------- | ------------------------------------------------------------------- |
| `control`                 | `string`               | The name of the sort control                                        |
| `column`, `direction`     | `(position) => string` | The label of each row's two selects, counting from 1                |
| `none`                    | `string`               | The column choice that removes the last sort                        |
| `ascending`, `descending` | `string`               | The two direction choices                                           |
| `announcement`            | `(sorts) => string`    | Announced instead of `sortedAnnouncement` for two or three sorts    |
| `summary`                 | `(sorts) => string`    | Passed to `caption` instead of `sortSummary` for two or three sorts |

`announcement` and `summary` take the sorts in order, each as `{ columnLabel, direction }`.

`PaginationLabels`:

| Entry                                               | Type                           | Where it appears                                        |
| --------------------------------------------------- | ------------------------------ | ------------------------------------------------------- |
| `pageSize`                                          | `string`                       | The label of the page size select                       |
| `navigation`                                        | `string`                       | The accessible name of the landmark around the controls |
| `firstPage`, `previousPage`, `nextPage`, `lastPage` | `string`                       | Each button's tooltip and accessible name               |
| `pageStatus`                                        | `(page, totalPages) => string` | The live region beside the controls                     |

`SearchInput` takes its own two: `name`, the accessible name, and `placeholder`.

### Props

| Prop                    | Type                                                                                                                 | Description                                                                                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rows`                  | `readonly T[]`                                                                                                       | Rows to display, already searched by the caller. The table applies column filters itself.                                                                                                                                      |
| `columns`               | `readonly Column<T, Id>[]`                                                                                           | Built with `columns<T>()`. The id union is inferred from this array alone.                                                                                                                                                     |
| `getRowId`              | `(row: T) => string`                                                                                                 | Must be unique per row and keep one identity across renders. See below.                                                                                                                                                        |
| `state`                 | `TableState<Id>`                                                                                                     | The sorts, page, page size, search term, hidden columns and filters. See Table state.                                                                                                                                          |
| `onSortChange`          | `(columnId: Id) => void`                                                                                             | A header was activated, without Shift where `onSortsChange` is in use. Feed it to `applyTableAction` to get the next state.                                                                                                    |
| `onSortsChange`         | `(sorts: readonly ColumnSort<Id>[]) => void`                                                                         | Optional. Shift+click or the sort control changed the sorts; receives the whole next list. Needs a `sorts` label group too.                                                                                                    |
| `onPageChange`          | `(page: number) => void`                                                                                             | A pagination control was activated.                                                                                                                                                                                            |
| `onPageSizeChange`      | `(pageSize: number) => void`                                                                                         | The page size select changed.                                                                                                                                                                                                  |
| `onHiddenColumnsChange` | `(hiddenColumnIds: readonly Id[]) => void`                                                                           | Optional. A column was shown or hidden; receives the whole next list. The control renders only with a `columnVisibility` label too.                                                                                            |
| `stickyHeader`          | `boolean`                                                                                                            | Optional. Keeps the header row in view as the page scrolls, above 768px. A control pushed past the table's edge is then no longer scrolled into view when it takes focus.                                                      |
| `pinFirstColumn`        | `boolean`                                                                                                            | Optional. Keeps the first visible column in view in a sideways scroll at 768px and below. Match `--yart-color-surface` to what is behind the table. At that width, `@container` and `cqi` in cells measure the table.          |
| `columnWidths`          | `ColumnWidths<Id>`                                                                                                   | Optional. Shares for above 768px and pixel sizes for 768px and below, drawn with or without the controls. See Resizing columns.                                                                                                |
| `onColumnWidthsChange`  | `(widths: ColumnWidths<Id>) => void`                                                                                 | Optional. A width was set or reset; receives the whole next value. The controls render only with a `columnWidths` label group too.                                                                                             |
| `onFiltersChange`       | `(filters: readonly ColumnFilter<Id>[]) => void`                                                                     | Optional. A filter was set or cleared; receives the whole next list. The controls render only with a `filters` label group and a column that declares `filter`.                                                                |
| `loading`               | `boolean`                                                                                                            | True while a request is in flight. A refetch leaves the table mounted and marks it busy.                                                                                                                                       |
| `datasetReady`          | `boolean`                                                                                                            | False until the collection has arrived at least once. The `loading` label renders only while `loading` is true and this is false, so a refetch that returns no rows does not claim a download.                                 |
| `errorMessage`          | `string \| null`                                                                                                     | Renders in place of the table, in a live region so it is announced. Text, not an error object, so no component tier sees a cause. Pass `onRetry` alongside it when the failure is not something editing the query can correct. |
| `onRetry`               | `() => void`                                                                                                         | Optional. Called when the user activates the retry control. Omit it when the caller has no retry to offer.                                                                                                                     |
| `onSortSettled`         | `(sortColumnId: Id \| null, sortDirection: "asc" \| "desc" \| null, thenSortBy?: readonly ColumnSort<Id>[]) => void` | Optional. Called whenever the sorts in `state` become the order on screen. A sort the table has not kept over more than 5,000 rows finishes across frames, so a caller writing the address can wait for this.                  |
| `labels`                | `DataTableLabels`                                                                                                    | Every string the table renders. See Labels.                                                                                                                                                                                    |

If both `loading` and `errorMessage` are set, `errorMessage` wins. Every column is sortable.

### Table state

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

Start from `DEFAULT_TABLE_STATE` and move it only through `applyTableAction`, which takes seven actions: `sort`, `sorts`, `page`, `pageSize`, `query`, `hiddenColumns` and `filters`. A `sort` action cycles the same column ascending, descending, unsorted, starts a different column ascending, and drops `thenSortBy`. A `sorts` action takes the whole next list. A `sort`, `sorts`, `pageSize`, `query` or `filters` action returns the table to page 1; `page` and `hiddenColumns` do not. `parseTableState` and `serializeTableState` own the five keys `q`, `sort`, `page`, `size` and `hide`, so a host page that already uses one of them for something else has to rename its own. A caller that passes them its columns also gives them every key opening with `filter.`.

### What `getRowId` has to guarantee

It does two jobs: it keys the rows for reconciliation, and it breaks ties between equal values in the sort. So no two rows may share an id. If two do, React can reuse one row's DOM for the other, and the tiebreak cannot order the pair.

It returns a string, and the tiebreak compares that string as text, so an id that is really a number has to be padded to sort as one. Unpadded, `"2"` sorts after `"1934976309"`, so the city with id 2 comes after every city it ties with. `cityRowId` pads to ten digits for that reason.

The function itself has to keep one identity across renders, which is why `cityRowId` is declared at module scope. The sort cache and the background sort both key on it, so passing a new function on every render re-sorts the rows each time, and above 5,000 rows it restarts a sort that is still running.

### Adding a dataset to this app

Each page passes `DatasetPage` one config:

```tsx
export const CITY_PAGE: DatasetConfig<City, CityColumnId> = {
  domain: "cities",
  search: getCities,
  buildColumns: buildCityColumns,
  getRowId: cityRowId,
  columnIds: CITY_COLUMN_IDS,
};

createRoot(container).render(
  <StrictMode>
    <DatasetPage config={CITY_PAGE} />
  </StrictMode>,
);
```

A config is declared at module scope because the identities of its functions key the page's memos and its fetch. `DatasetPage` adds what the minimal example leaves out: the fetch and its retry, the address sync, the search debounce, and the translated labels.

A third dataset takes these steps, with the films page as the model for each:

1. **Data.** Under `src/data/<name>/`, the row type, a row parser and search key, and one call to `createEnvelopeLoader` from `src/data/loadEnvelope.ts`. Import the JSON for its URL, never as a value, and add it to `.prettierignore` and to `sonar.exclusions`.
2. **Search.** `src/api/get<Name>.ts`, like `src/api/getFilms.ts`.
3. **Columns.** `src/features/<name>/<name>Columns.ts`: a `build<Name>Columns(catalog, tag)` builder, the column id union taken from one base build, and a unique `getRowId`. See `src/features/films/filmColumns.ts`.
4. **Config.** `src/features/<name>/<name>Page.ts`, with no barrel file. Import it from one entry only: imported from two, its dataset lands in their shared chunk and the build fails.
5. **Copy.** A block for the new domain in each of the four catalogs in `src/i18n/catalogs/`. The English catalog's keys define `DomainId`, so the header nav fails to compile until it links the new page. Add the data source to the footer's credits as well.
6. **Shell.** An HTML file at the repo root copied from `movies.html`, plus an entry module like `src/movies.tsx`. The boot plugin in `vite.config.ts` injects the theme and locale script from `src/bootDocument.ts` into every shell, so a new shell carries none. Add the shell to `build.rollupOptions.input` in `vite.config.ts` and to `SHELLS` in `src/toolchain.test.ts`, and raise `COMMITTED_SHELLS` beside it. [Decision record 1](docs/adr/0001-two-html-shells.md) names a third shell as the point where a router becomes worth adding.

## Configuring

### Columns

Columns are built with `columns<T>()`, which returns two methods. `key` names a field on the row and reads it; `accessor` computes a value the row does not carry:

```tsx
const col = columns<Part>(new Intl.Collator("en-US"));

col.key("name", { label: "Part" });
col.accessor("total", (row) => row.qty * row.unitPrice, { label: "Total" });
```

`key` is constrained to the row type's own string keys, so a misspelled field is a compile error rather than a column of `undefined`. `accessor` takes any id, because its value is computed and answers to no field.

Ids have to be unique. A builder throws on an id it has already issued, so use one builder per column array.

| Option       | Type                          | Default                                                                                                                                                         |
| ------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`      | `string`                      | Required. The header text and the column's name in sort announcements                                                                                           |
| `numeric`    | `boolean`                     | `false`. When true, cells align to the end and use tabular figures                                                                                              |
| `renderCell` | `(value, row) => ReactNode`   | The value as a string, or an empty cell when it is `null` or `undefined`                                                                                        |
| `filter`     | `"values" \| "range"`         | None. Lists the column's values, or, for numbers, takes a minimum and maximum. See Filtering columns                                                            |
| `compare`    | `(a, b, direction) => number` | The shared comparator, below                                                                                                                                    |
| `width`      | `string`                      | None. A CSS width for the header cell. Above 768px, once any shown column has a share from `columnWidths`, every column takes one and `width` no longer applies |

`renderCell` and `compare` receive the column's value already read, so neither has to know where it came from:

```tsx
const COUNT = new Intl.NumberFormat("en-US");

col.key("qty", {
  label: "Quantity",
  numeric: true,
  renderCell: (value) => COUNT.format(value),
  compare: (a, b, direction) => (direction === "asc" ? a - b : b - a),
});
```

A custom `compare` gets the direction and returns the order for that direction, so it decides where blank values go. Rows it calls equal are still ordered by `getRowId` afterward.

The header and the cells both come from the column array, so adding or reordering a column is one edit.

### Sort comparison

A column without its own `compare` uses the shared comparator in `src/components/compareRows.ts`. Numbers compare as numbers, everything else goes through the collator passed to `columns<T>()`, and blank values (`""`, `null`, `undefined` and `NaN`) sort last in both directions. Rows that compare equal are ordered by `getRowId`, so the same rows always come out in the same order.

Construct the collator once and reuse it; building one inside each comparison is what makes a sort slow. This app keeps one per language through `collatorFor` in `src/i18n/format.ts`. Put dates or a custom ordering in a column's own `compare`.

### Page size options

The page size select offers `PAGE_SIZE_OPTIONS`, a fixed package export: 10, 25, 50 and 100. The default is `DEFAULT_TABLE_STATE.pageSize`, 10, and it has to be one of the options. The same list validates `size` in the address, so a link naming a size that was removed opens at the default.

The first, previous, next and last controls hide when there is only one page; the page size select stays. A page past the end of the results shows the last page without changing the stored page.

## Design notes

### Why `columns<T>()` is curried

`columns<T>()` is curried because TypeScript infers all of a call's type arguments or none of them: the row type is the one thing you know and the compiler cannot guess, so you supply it once and the column id and value type are inferred per call.

### Why the column builders follow the locale

```tsx
// A builder rather than a constant, because both halves of a column follow the
// reader: the label comes out of the catalog and the population cell is grouped
// by the reader's own rule. The collator is fused into the default comparator
// here, which is what keeps the sort module free of any of this.
export function buildCityColumns(catalog: Catalog, tag: string) {
  const col = columns<City>(collatorFor(tag));
  const number = numberFormatFor(tag);

  return [
    col.key("name", { label: catalog.columnName }),
    col.key("country", { label: catalog.columnCountry }),
    col.key("population", {
      label: catalog.columnPopulation,
      renderCell: (value) => number.format(value),
    }),
  ];
}

// The literal union of the ids above, with no assertion written anywhere. It
// comes off one base build kept at module scope for this purpose alone: which
// columns exist is the same in every language, only what they are called moves.
const BASE_COLUMNS = buildCityColumns(en, "en-US");
export type CityColumnId = (typeof BASE_COLUMNS)[number]["id"];
```

Call the builder from a component body, never bare during render, and key the memo on exactly the catalog and the tag. A new array identity re-sorts the whole collection and re-slices the page, which over fifty thousand rows is the most expensive thing the container can do by accident.

### Why label entries take values

An entry that weaves a value takes that value rather than an already-composed phrase. A caller handing over a finished word has made a grammatical decision one layer too early, which is what made the old sort summary untranslatable.

### Why every column is sortable

There is no per-column opt out, because the previous one existed to keep a hand-written `<tbody>` in step with the header array, and neither is hand-written now.

### Why the container debounces

`SearchInput` calls `onChange` on every keystroke and `DataTable` renders whatever `rows` it is given. Neither of them knows what a pause in typing means. The container between them does: `DatasetView` holds what is in the box, and the one term that typing settles on drives the page reset, the address write, and the request behind it. Swapping the 150ms delay for 300ms, or replacing the simulated API with a real endpoint, touches no table code.

`useDebouncedCallback` debounces the call rather than a value, so it stays usable straight from an event handler. It hands back a scheduler and a cancel:

```tsx
const { schedule, cancel } = useDebouncedCallback(
  commitSearch,
  SEARCH_DEBOUNCE_MS,
);
```

Cancelling covers a back navigation that lands inside the window. Without it, the term the reader typed a moment ago lands on top of the view they navigated back to.

Running the commit and its result as React transitions was measured against this delay, and came out slower on two of eight timings. [Decision record 17](docs/adr/0017-search-keeps-its-debounce.md) has the numbers.

### Why the comparator takes the direction

The shared comparator takes the direction rather than being flipped by its caller, which is what lets blanks sort last in both directions. Negating a direction-free comparator instead puts every blank first on descending, and on real data that is a first page of empty cells.

### Why the page is clamped where it is read

The page position is clamped where it is read, not where it is stored. A result set that narrows renders the last available page; one that widens again restores the user to where they were. Nothing writes a corrected page back into state, which is what lets a position arrive from outside, from a click or from a restored address.

### Why nothing reports from production

The demo sends nothing anywhere: no error reporting, no Web Vitals beacon. A failure shows only to the reader who hit it, and performance is measured in CI by the benchmarks, the latency spec and Lighthouse. A static page with no server has nowhere to send a report of its own, and a hosted service would add a dependency and a privacy notice to a page that collects nothing. [Decision record 19](docs/adr/0019-nothing-reports-from-production.md) has the trade-off. A host using the package reports through its own error boundary.

## Testing

### Unit tests

The suite drives the component the way a user does, through roles and labels rather than internals:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect } from "vitest";

it("sorts by population descending on the second activation", async () => {
  const user = userEvent.setup();
  render(
    <DatasetPage
      config={{ ...CITY_PAGE, search: () => Promise.resolve(rows) }}
    />,
  );
  await screen.findByRole("table");

  // The activation lives on the button, the state lives on the cell.
  const header = screen.getByRole("columnheader", { name: /Population/ });
  const sortButton = screen.getByRole("button", { name: "Population" });

  await user.click(sortButton); // ascending
  await user.click(sortButton); // descending

  expect(header).toHaveAttribute("aria-sort", "descending");
});
```

The assertions read `aria-sort`, the same attribute a screen reader announces, so a passing test is evidence the announcement is right.

### Integration tests

A second suite under `e2e/` runs in a real browser against a production build, covering what a simulated DOM cannot show: that reopening a link restores the search, sort, page, hidden columns and filters it carries; that Back and Forward move through history the way the shareable-link design intends; that the theme and the language are stamped before the first paint rather than after the page loads; that the dataset arrives over the network as a separate content-hashed asset; that sorting, filtering, paging, changing the page size and searching stay responsive with the processor slowed fourfold; that the films page keeps an address of its own, independent of the cities page; that the header row and the first column stay in view as the page and the table scroll; that the page stays legible when the operating system forces its own color palette; and that neither page scrolls sideways on a phone-width screen, in any language.

After the end-to-end suite, CI runs Lighthouse three times on each page in mobile mode against the same build, writes the median of each metric to the job summary and to a comment on the pull request, and attaches the reports. It is advisory, so a slow score or a failed audit never fails the build; `npm run lighthouse` runs it locally after `npm run build`, on the same headless Chromium the browser suites use.

### Code coverage

The pipeline sends two reports to [Codecov](https://codecov.io/gh/funkadelic/YART): the coverage the hundred percent gate is measured on, and a JUnit report from each of the three suites. A test that fails intermittently is flagged as a flake.

### Mutation testing

[StrykerJS](https://stryker-mutator.io) is configured for mutation testing, run by hand as `npm run test:mutation`. A run takes about ten minutes and writes `reports/mutation/mutation.html`, which is gitignored.

### Visual regression tests

`e2e/visual.spec.ts` captures how the table renders: the cities page in its default view, a searched, sorted and paged view, the dark theme, a right-to-left language, empty results and a hovered row, plus the films page in its default view and a right-to-left language. [Chromatic](https://www.chromatic.com/) compares each snapshot with the accepted baseline. CI uploads them on pull requests and on `main`, where changes are accepted automatically. Locally, `npm run chromatic` uploads the snapshots a full `npm run test:e2e` archived.

### Static analysis

[fallow](https://github.com/fallow-rs/fallow) reads the TypeScript tree without running it and reports unused files, exports and dependencies, duplicated code, and a maintainability score per file. Run it by hand with `npm run fallow`. It exits non-zero on a finding but does not run in CI, so a finding is something to read and decide about rather than a broken build.

Two other analyzers run in CI. [SonarQube Cloud](https://sonarcloud.io/project/overview?id=funkadelic_yart) scans every push to `main` and each pull request that changes the code it covers, except those from Dependabot and forks, and reads the coverage report alongside the code. [CodeQL](https://codeql.github.com/), through GitHub's default setup, checks the JavaScript, TypeScript and workflow files on pushes to `main`, on pull requests, and once a week.

## Benchmarks

The suites under `bench/` run the shipping sort, column filter, search, dataset parse, page slice, view state, column and locale code over seeded rows shaped like each dataset. Every pull request runs them under [CodSpeed](https://app.codspeed.io/funkadelic/YART), which counts instructions instead of timing them and reports changes against the base branch without failing the build.

```bash
npm run bench
```

Codecov also tracks bundle size. After each build, its standalone analyzer uploads the size of every emitted asset, with no breakdown by module. Each pull request shows the change against `main` and flags one over 5%. Separately, `src/bundle.test.ts` fails the test suite if the gzipped JavaScript totals more than 90 kB or the CSS more than 3.3 kB. It also fails if dataset rows show up in any JavaScript chunk, which is what importing a dataset as a value instead of a URL does.

## Scripts

| Script                    | What it does                                                               |
| ------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`             | Start the dev server with hot reload                                       |
| `npm run build`           | Build the production bundle                                                |
| `npm run build:lib`       | Build the npm package into `lib/`                                          |
| `npm run preview`         | Serve the built bundle locally                                             |
| `npm test`                | Run the test suite once                                                    |
| `npm run test:watch`      | Run the test suite in watch mode                                           |
| `npm run test:coverage`   | Run the test suite once with coverage, which CI enforces at 100%           |
| `npm run test:browser`    | Run the accessibility checks in a real Chromium                            |
| `npm run test:e2e`        | Run the end-to-end suite in a real Chromium against a built bundle         |
| `npm run test:package`    | Pack the package and check the tarball a consumer installs                 |
| `npm run lighthouse`      | Audit both pages' performance on a built bundle and report the medians     |
| `npm run test:mutation`   | Change the source a piece at a time and report what no test catches        |
| `npm run chromatic`       | Upload the snapshots a full `npm run test:e2e` archived, for visual review |
| `npm run bench`           | Run the benchmark suites and print a table per suite                       |
| `npm run typecheck`       | Check types without emitting output                                        |
| `npm run fallow`          | Report unreachable code, duplication and per-file maintainability          |
| `npm run lint`            | Run ESLint then Stylelint; a warning fails it (`lint:fix` to autofix)      |
| `npm run format`          | Run Prettier                                                               |
| `npm run format:check`    | Check formatting without rewriting anything                                |
| `npm run generate:cities` | Regenerate the committed cities asset from the upstream CSV export         |
| `npm run generate:films`  | Regenerate the committed films asset from the recorded SPARQL query        |
| `npm run tokens:build`    | Regenerate the committed token stylesheet from the files in `tokens/`      |

`npm run test:browser` and `npm run test:e2e` both drive a real Chromium. `npm ci` downloads neither that browser nor the system libraries it needs, so a clean clone fetches both once with `npx playwright install --with-deps --only-shell chromium`, whose `--with-deps` half needs `sudo` on Linux. CI runs that same command, so every path installs the same binary.

`npm run test:e2e` serves a production build rather than making one, so run `npm run build` first. Without a build it stops in well under a second and names the command to run.

Both are optional for ordinary development. `npm test` needs nothing extra, and the accessibility sweep runs only under `npm run test:browser`.

The three suites CI runs each write a JUnit report into `junit/`, which is gitignored. Nothing local reads them; they exist for the upload.

## Decisions

The reasoning behind the structure is in [`docs/adr/`](docs/adr/README.md), one file per decision: why there are two HTML shells and no router, why the address holds the view state, why the table knows nothing about cities, and why the rows are not virtualized.

[`docs/frontend-practices.md`](docs/frontend-practices.md) is the survey those sit under, including the practices this repo weighed and chose not to adopt, each with what would change the answer.

## Notes and next steps

There is no server. `getCities` and `getFilms` search an array held in memory, so everything below is what a real backend would change. Worth doing before it ships:

- The dataset arrives as a separate content-hashed JSON asset rather than being compiled into the bundle, but filtering and sorting still run over the whole result set on the main thread. That is fine at this size. Past it, the work belongs behind a paginated, sorted API rather than in the browser.
- Every row renders, so a page size of 100 is 100 rows in the DOM and there is no way to ask for every row. Virtualization would fix both.

## License

The source in this repository is MIT licensed; see `LICENSE`. The npm package carries only the table and its stylesheet, no dataset, so neither dataset license below reaches it.

The city dataset is not covered by that license. It is redistributed from SimpleMaps under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and keeps those terms, which the Data attribution section below states.

The film dataset is not covered by it either. It is drawn from Wikidata and dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), which asks for nothing and gets the credit below as a courtesy.

## Data attribution

City data from [simplemaps.com World Cities](https://simplemaps.com/data/world-cities), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: unused columns removed, rows ordered by population.

The upstream release is World Cities Database (basic) v1.91.3. The full terms ship with the data as `src/data/worldcities/license.txt` and `src/data/worldcities/license.pdf`.

The committed asset is `src/data/worldcities/cities.json`, 50,250 rows. It was serialized by `scripts/generate-cities.mjs` from the row data this repository already carried, not from a fresh run over the upstream CSV export. Later revisions are regenerated by that script from the upstream `worldcities.csv` export, which orders rows by descending population and breaks ties by ascending id, so a regenerated file is not expected to be byte-identical to the committed one. `src/data/worldcities/license.txt` records the same provenance.

Film data from [Wikidata](https://www.wikidata.org), dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Modified: unused bindings dropped, multi-valued properties collapsed to arrays, rows limited to films carrying at least 20 sitelinks.

This credit is a courtesy, not an obligation. CC0 requires no attribution at all, and the Wikidata data access page asks for the mention rather than requiring it. The verdict, its sources, and the one inference behind it are recorded in [`src/data/films/license.md`](src/data/films/license.md).

The committed asset is `src/data/films/films.json`, 8,945 rows, regenerated by `scripts/generate-films.mjs` from the SPARQL query recorded in `scripts/films.rq`.
