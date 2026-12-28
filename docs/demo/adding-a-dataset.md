# Adding a dataset

Each dataset page passes `DatasetPage` one config:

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

A config is declared at module scope because the identities of its functions key the page's memos and its fetch. `DatasetPage` adds what the [minimal table](https://github.com/funkadelic/YART#a-minimal-table) leaves out: the fetch and its retry, the address sync, the search debounce, and the translated labels.

A third dataset takes these steps, with the films page as the model for each:

1. **Data.** Under `src/data/<name>/`, the row type, a row parser and search key, and one call to `createEnvelopeLoader` from `src/data/loadEnvelope.ts`. Import the JSON for its URL, never as a value, and add it to `.prettierignore` and to `sonar.exclusions`.
2. **Search.** `src/api/get<Name>.ts`, like `src/api/getFilms.ts`.
3. **Columns.** `src/features/<name>/<name>Columns.ts`: a `build<Name>Columns(catalog, tag)` builder, the column id union taken from one base build, and a unique `getRowId`. See `src/features/films/filmColumns.ts`.
4. **Config.** `src/features/<name>/<name>Page.ts`, with no barrel file. A dataset can be reached from more than one page, as the films are from the server page too, as long as no page reaches two. The preload step in `vite.config.ts` follows each entry's imports and fails the build unless it finds exactly one dataset.
5. **Copy.** A block for the new domain in each of the four catalogs in `src/i18n/catalogs/`. The English catalog's keys define `DomainId`, so the header nav fails to compile until it links the new page. Add the data source to the footer's credits as well.
6. **Shell.** An HTML file at the repo root copied from `movies.html`, plus an entry module like `src/movies.tsx`. The boot plugin in `vite.config.ts` injects the theme and locale script from `src/bootDocument.ts` into every shell, so a new shell carries none. Add the shell to `build.rollupOptions.input` in `vite.config.ts`, to the list in `e2e/globalSetup.ts` and to `SHELLS` in `src/toolchain.test.ts`, and raise `COMMITTED_SHELLS` beside it. There is already a third shell, `server.html`, for the server page, and [decision record 28](../adr/0028-a-mock-server-in-the-published-demo.md) says why it brought no router.
7. **Checks.** In `src/bundle.test.ts`, add the shell to `SHELLS` and `SHELL_DATASET` and the dataset to `HASHED_JSON_ASSET`, raise the dataset counts, and give the page a limit of its own in `JS_PAGE_BUDGET_BYTES`. `e2e/dataset.spec.ts` checks the download of the cities asset only, so copy it if the new dataset needs a check of its own. Write an accessibility sweep like `src/a11y.films.browser.test.tsx`, and pair it with the entry module in `BROWSER_SWEEPS` in `src/toolchain.test.ts`.
