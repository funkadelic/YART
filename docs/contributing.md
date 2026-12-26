# Contributing

The [README](../README.md#running-the-demo) covers installing and starting the dev server.

The history contains a one-time commit that reformatted every file. Run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once in your clone so `git blame` skips it and keeps pointing at the commit that wrote each line.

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

## Browser targets

`BUILD_TARGET` in `vite.shared.ts` is the one place these versions live, shared by the app build and the library build. It names them explicitly instead of taking the bundler default, so a Vite upgrade cannot change which browsers the output targets. Lightning CSS minifies the stylesheet against the same targets, so the array decides both which syntax is lowered and which vendor prefixes the stylesheet gets.

To raise the floor, edit that array and the list in the [README](../README.md#browser-support).

## Adding a dataset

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

A config is declared at module scope because the identities of its functions key the page's memos and its fetch. `DatasetPage` adds what the [minimal table](../README.md#a-minimal-table) leaves out: the fetch and its retry, the address sync, the search debounce, and the translated labels.

A third dataset takes these steps, with the films page as the model for each:

1. **Data.** Under `src/data/<name>/`, the row type, a row parser and search key, and one call to `createEnvelopeLoader` from `src/data/loadEnvelope.ts`. Import the JSON for its URL, never as a value, and add it to `.prettierignore` and to `sonar.exclusions`.
2. **Search.** `src/api/get<Name>.ts`, like `src/api/getFilms.ts`.
3. **Columns.** `src/features/<name>/<name>Columns.ts`: a `build<Name>Columns(catalog, tag)` builder, the column id union taken from one base build, and a unique `getRowId`. See `src/features/films/filmColumns.ts`.
4. **Config.** `src/features/<name>/<name>Page.ts`, with no barrel file. Import it from one entry only: imported from two, its dataset lands in their shared chunk and the build fails.
5. **Copy.** A block for the new domain in each of the four catalogs in `src/i18n/catalogs/`. The English catalog's keys define `DomainId`, so the header nav fails to compile until it links the new page. Add the data source to the footer's credits as well.
6. **Shell.** An HTML file at the repo root copied from `movies.html`, plus an entry module like `src/movies.tsx`. The boot plugin in `vite.config.ts` injects the theme and locale script from `src/bootDocument.ts` into every shell, so a new shell carries none. Add the shell to `build.rollupOptions.input` in `vite.config.ts` and to `SHELLS` in `src/toolchain.test.ts`, and raise `COMMITTED_SHELLS` beside it. [Decision record 1](adr/0001-two-html-shells.md) names a third shell as the point where a router becomes worth adding.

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
