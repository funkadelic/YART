# Design notes

Short answers to why the code is shaped the way it is. The larger decisions have [records of their own](adr/README.md).

## Why `columns<T>()` is curried

`columns<T>()` is curried because TypeScript infers all of a call's type arguments or none of them: the row type is the one thing you know and the compiler cannot guess, so you supply it once and the column id and value type are inferred per call.

## Why the column builders follow the locale

```tsx
// A builder rather than a constant, because both halves of a column follow the
// reader: the label comes out of the catalog and the population cell is grouped
// by the reader's own rule. The collator is fused into the default comparator
// here, which is what keeps the sort module free of any of this.
export function buildCityColumns(catalog: Catalog, tag: string) {
  const col = columns<City>(collatorFor(tag));
  const number = numberFormatFor(tag);
  const headings = catalog.cities.columns;

  return [
    col.key("name", { label: headings.name }),
    col.key("country", { label: headings.country }),
    col.key("population", {
      label: headings.population,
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

## Why label entries take values

An entry that weaves a value takes that value rather than an already-composed phrase. A caller handing over a finished word has made a grammatical decision one layer too early, which is what made the old sort summary untranslatable.

## Why every column is sortable

There is no per-column opt out, because the previous one existed to keep a hand-written `<tbody>` in step with the header array, and neither is hand-written now.

## Why the container debounces

`SearchInput` calls `onChange` on every keystroke and `DataTable` renders whatever `rows` it is given. Neither of them knows what a pause in typing means. The container between them does: `DatasetView` holds what is in the box, and the one term that typing settles on drives the page reset, the address write, and the request behind it. Swapping the 150ms delay for 300ms, or replacing the simulated API with a real endpoint, touches no table code.

`useDebouncedCallback` debounces the call rather than a value, so it stays usable straight from an event handler. It hands back a scheduler and a cancel:

```tsx
const { schedule, cancel } = useDebouncedCallback(
  commitSearch,
  SEARCH_DEBOUNCE_MS,
);
```

Canceling covers a back navigation that lands inside the window. Without it, the term the reader typed a moment ago lands on top of the view they navigated back to.

Running the commit and its result as React transitions was measured against this delay, and came out slower on two of eight timings. [Decision record 17](adr/0017-search-keeps-its-debounce.md) has the numbers.

## Why the comparator takes the direction

The shared comparator takes the direction rather than being flipped by its caller, which is what lets blanks sort last in both directions. Negating a direction-free comparator instead puts every blank first on descending, and on real data that is a first page of empty cells.

## Why the page is clamped where it is read

The page position is clamped where it is read, not where it is stored. A result set that narrows renders the last available page; one that widens again restores the user to where they were. Nothing writes a corrected page back into state, which is what lets a position arrive from outside, from a click or from a restored address.

## Why nothing reports from production

The demo sends nothing anywhere: no error reporting, no Web Vitals beacon. A failure shows only to the reader who hit it, and performance is measured in CI by the benchmarks, the latency spec and Lighthouse. A static page with no server has nowhere to send a report of its own, and a hosted service would add a dependency and a privacy notice to a page that collects nothing. [Decision record 19](adr/0019-nothing-reports-from-production.md) has the trade-off. A host using the package reports through its own error boundary.

## What a real backend would change

There is no server. `getCities` and `getFilms` search an array held in memory, so everything below is what a real backend would change. Worth doing before it ships:

- The dataset arrives as a separate content-hashed JSON asset rather than being compiled into the bundle, but filtering and sorting still run over the whole result set on the main thread. That is fine at this size. Past it, the work belongs behind a paginated, sorted API rather than in the browser.
- Every row renders, so a page size of 100 is 100 rows in the DOM and there is no way to ask for every row. Virtualization would fix both.
