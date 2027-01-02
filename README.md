# Yet Another React Table (YART)

![YART](docs/assets/yart-wordmark.svg)

[![npm version](https://img.shields.io/npm/v/yet-another-react-table?logo=npm)](https://www.npmjs.com/package/yet-another-react-table)
[![CI](https://github.com/funkadelic/YART/actions/workflows/ci.yml/badge.svg)](https://github.com/funkadelic/YART/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/endpoint?url=https%3A%2F%2Fgist.githubusercontent.com%2Ffunkadelic%2Fe814bc9b80ce48781f29b860011051d9%2Fraw%2Fyart-tests.json)](https://app.codecov.io/gh/funkadelic/YART/tests/main)
[![codecov](https://codecov.io/gh/funkadelic/YART/branch/main/graph/badge.svg)](https://codecov.io/gh/funkadelic/YART)
[![CodSpeed](https://img.shields.io/endpoint?url=https://codspeed.io/badge.json)](https://app.codspeed.io/funkadelic/YART?utm_source=badge)
[![License](https://img.shields.io/npm/l/yet-another-react-table)](LICENSE)

An accessible React table that sorts, filters and paginates large datasets, in the browser or from your server. This repository holds the npm package, `yet-another-react-table`, and a demo app built on it.

**[Live demo](https://funkadelic.github.io/YART/)**: 50,250 world cities, with 8,945 films on [a second page](https://funkadelic.github.io/YART/movies.html) and a [third](https://funkadelic.github.io/YART/server.html) where a mock server in the browser sorts and pages them.

<a href="https://funkadelic.github.io/YART/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-still.png">
    <img src="docs/assets/demo.webp" alt="The city table being searched, filtered, sorted by two columns, resized, scrolled under its sticky header, and switched to Spanish and French">
  </picture>
</a>

## Features

- Sorting by up to three columns, by header click or from a menu of native selects
- Pagination, a search box, and optional column filters, hidden columns and resizable columns
- Custom cell formatting, with a function per column that gets the value and its row and returns text or JSX
- An optional button that downloads every matching row as CSV
- An optional sticky header, and a first column that can stay pinned on narrow screens
- Server mode: your server searches, filters and sorts, and the table shows one page at a time
- Search, sorts, page, filters and hidden columns carried in the address, so a link reopens them
- Built for keyboard and screen reader use, with automated accessibility checks in a real browser in CI
- Light, dark and forced colors, themed through CSS custom properties
- Every string passed in as a prop, with right-to-left layouts supported

The [demo's feature list](docs/demo/features.md) describes how each one behaves in the demo.

## Installing

```sh
npm install yet-another-react-table
```

React is a peer dependency, at the range the package declares. Import the components and helpers from the package root, and the stylesheet once anywhere in the app:

```tsx
import { DataTable, columns } from "yet-another-react-table";
import "yet-another-react-table/styles.css";
```

The package is ESM only. [Getting started](docs/guide/getting-started.md#package-format) covers React Server Components and TypeScript setup.

## A minimal table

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

## Documentation

Read it at [funkadelic.github.io/YART/docs](https://funkadelic.github.io/YART/docs/), or here:

- **Using the package:** [getting started](docs/guide/getting-started.md), [columns](docs/guide/columns.md), [search and filters](docs/guide/search-and-filters.md), [sorting](docs/guide/sorting.md), [pagination](docs/guide/pagination.md), [server mode](docs/guide/server-mode.md), [shareable links](docs/guide/shareable-links.md), [styling](docs/guide/styling.md), [labels](docs/guide/labels.md), [props](docs/guide/props.md)
- **The demo:** [features](docs/demo/features.md), [accessibility](docs/demo/accessibility.md), [internationalization](docs/demo/internationalization.md), [adding a dataset](docs/demo/adding-a-dataset.md)
- **Working on this repo:** [setup and scripts](docs/contributing/setup-and-scripts.md), [testing](docs/contributing/testing.md), [benchmarks](docs/contributing/benchmarks.md)
- **Why it is built this way:** [design notes](docs/design-notes.md), [decision records](docs/adr/README.md), [front-end practices](docs/frontend-practices.md)

## Browser support

The table and the demo support:

- Chrome 123 and above
- Edge 123 and above
- Firefox 120 and above, except the demo's server page, whose mock server needs 121
- Safari 17.5 and above

These are the first versions with native `light-dark()`, which is what lets the table follow the page's color scheme. [Decision record 13](docs/adr/0013-floor-at-native-light-dark.md) has the reasoning.

## Running the demo

Node 24 is required through `devEngines` in `package.json`. npm 10.9 or later checks it and stops `npm ci`, `npm install` and `npm run` on an older runtime; an older npm ignores the field. `.nvmrc` names the version for a version manager to pick up.

```sh
npm ci
npm run dev
```

Then open [http://localhost:5173/](http://localhost:5173/).

## License

The source in this repository is MIT licensed; see `LICENSE`. The npm package carries only the table and its stylesheet, no dataset, so neither dataset license below reaches it.

The city dataset is redistributed from SimpleMaps and keeps its own license, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Data attribution section below states its terms.

The film dataset is drawn from Wikidata and dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The credit below is a courtesy.

## Data attribution

City data from [simplemaps.com World Cities](https://simplemaps.com/data/world-cities), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: unused columns removed, rows ordered by population.

The upstream release is World Cities Database (basic) v1.91.3. The full terms ship with the data as `src/data/worldcities/license.txt` and `src/data/worldcities/license.pdf`.

The committed asset is `src/data/worldcities/cities.json`, 50,250 rows. It was serialized by `scripts/generate-cities.mjs` from the row data this repository already carried, not from a fresh run over the upstream CSV export. Later revisions are regenerated by that script from the upstream `worldcities.csv` export, which orders rows by descending population and breaks ties by ascending id, so a regenerated file is not expected to be byte-identical to the committed one. `src/data/worldcities/license.txt` records the same provenance.

Film data from [Wikidata](https://www.wikidata.org), dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Modified: unused bindings dropped, multi-valued properties collapsed to arrays, rows limited to films carrying at least 20 sitelinks.

CC0 requires no attribution, and the Wikidata data access page asks for a mention without requiring one. The verdict, its sources, and the one inference behind it are recorded in [`src/data/films/license.md`](src/data/films/license.md).

The committed asset is `src/data/films/films.json`, 8,945 rows, regenerated by `scripts/generate-films.mjs` from the SPARQL query recorded in `scripts/films.rq`.
