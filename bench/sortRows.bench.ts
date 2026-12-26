// The sort a header click runs, through both tables' shipping comparators.

import { withCodSpeed } from "@codspeed/tinybench-plugin";
import { Bench } from "tinybench";

import { sortRows } from "../src/components/DataTable/sortRows";
import { sortRowsCached } from "../src/components/DataTable/sortRowsCached";
import { sortRowsSliced } from "../src/components/DataTable/sortRowsSliced";
import type { SortDirection } from "../src/components/DataTable/tableState";
import {
  buildCityColumns,
  cityRowId,
} from "../src/features/cities/cityColumns";
import { buildFilmColumns, filmRowId } from "../src/features/films/filmColumns";
import { en } from "../src/i18n/catalogs/en";
import { resolveLocale } from "../src/i18n/resolveLocale";
import { cityRows, filmRows } from "./fixtures";
import { report } from "./harness";

/** Each shipped dataset's full size, which a click on the unfiltered page sorts. */
const CITY_ROWS = 50_250;
const FILM_ROWS = 8_945;

const { tag } = resolveLocale("en", []);
const cities = cityRows(CITY_ROWS);
const films = filmRows(FILM_ROWS);
const cityColumns = buildCityColumns(en, tag);
const filmColumns = buildFilmColumns(en, tag);

/** One key over a city column, looked up the way the table does. */
function cityKey(id: string, direction: SortDirection) {
  const column = cityColumns.find((candidate) => candidate.id === id);
  if (!column) throw new Error(`the city column ${id} is missing`);
  return { column, direction };
}

/** One key over a film column, looked up the way the table does. */
function filmKey(id: string, direction: SortDirection) {
  const column = filmColumns.find((candidate) => candidate.id === id);
  if (!column) throw new Error(`the film column ${id} is missing`);
  return { column, direction };
}

/** About the size a one-word search returns. */
const citySubset = cities.filter((_, at) => at % 30 === 0);

// Warmed outside the tasks, so the cached case measures reuse.
sortRowsCached(cities, [cityKey("name", "asc")], cityRowId);

const bench = withCodSpeed(new Bench());

bench
  .add(`sort ${CITY_ROWS} cities by name, ascending`, () => {
    sortRows(cities, [cityKey("name", "asc")], cityRowId);
  })
  .add(`sort ${CITY_ROWS} cities by name, descending`, () => {
    sortRows(cities, [cityKey("name", "desc")], cityRowId);
  })
  .add(`sort ${CITY_ROWS} cities by name across frames`, async () => {
    await sortRowsSliced(
      cities,
      [cityKey("name", "asc")],
      cityRowId,
      () => false,
    );
  })
  // Many rows share a country, so the second key settles most of them.
  .add(`sort ${CITY_ROWS} cities by country, then population`, () => {
    sortRows(
      cities,
      [cityKey("country", "asc"), cityKey("population", "desc")],
      cityRowId,
    );
  })
  // Numeric, so the collator is never reached.
  .add(`sort ${CITY_ROWS} cities by population, descending`, () => {
    sortRows(cities, [cityKey("population", "desc")], cityRowId);
  })
  // Three repeating values, so most comparisons fall to the identity tiebreak.
  .add(`sort ${CITY_ROWS} cities by capital class, ascending`, () => {
    sortRows(cities, [cityKey("capital", "asc")], cityRowId);
  })
  .add(`sort ${FILM_ROWS} films by title, ascending`, () => {
    sortRows(films, [filmKey("title", "asc")], filmRowId);
  })
  // The list comparator, which joins items before collating.
  .add(`sort ${FILM_ROWS} films by genres, ascending`, () => {
    sortRows(films, [filmKey("genres", "asc")], filmRowId);
  })
  .add(
    `sort a ${citySubset.length}-row subset by name from the cached order`,
    () => {
      sortRowsCached(citySubset, [cityKey("name", "asc")], cityRowId);
    },
  );

await bench.run();
report(bench);
