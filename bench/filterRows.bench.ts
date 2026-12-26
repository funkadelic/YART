// The filter a checked value or a typed bound runs, and the list a filter opens.

import { withCodSpeed } from "@codspeed/tinybench-plugin";
import { Bench } from "tinybench";

import {
  distinctValues,
  filterRows,
} from "../src/components/DataTable/filterRows";
import type { ColumnFilter } from "../src/components/DataTable/tableState";
import { buildCityColumns } from "../src/features/cities/cityColumns";
import { en } from "../src/i18n/catalogs/en";
import { resolveLocale } from "../src/i18n/resolveLocale";
import { cityRows } from "./fixtures";
import { report } from "./harness";

/** The shipped dataset's full size, which a filter on the unsearched page reads. */
const CITY_ROWS = 50_250;

const { tag } = resolveLocale("en", []);
const cities = cityRows(CITY_ROWS);
const cityColumns = buildCityColumns(en, tag);

/** The name column, defined, as distinctValues requires. */
const cityName = cityColumns.find((column) => column.id === "name");
if (!cityName) throw new Error("the city name column is missing");

const countries: ColumnFilter<"country"> = {
  columnId: "country",
  type: "values",
  values: [...new Set(cities.map((city) => city.country))].slice(0, 3),
};
const populations: ColumnFilter<"population"> = {
  columnId: "population",
  type: "range",
  min: 1_000_000,
  max: 10_000_000,
};

// Fails the run if a filter stops applying, which would read as a speedup.
for (const filter of [countries, populations]) {
  const { length } = filterRows(cities, cityColumns, [filter]);
  if (length === 0 || length === cities.length) {
    throw new Error(`the ${filter.columnId} filter kept ${length} rows`);
  }
}

const bench = withCodSpeed(new Bench());

bench
  .add(`filter ${CITY_ROWS} cities by three countries`, () => {
    filterRows(cities, cityColumns, [countries]);
  })
  .add(`filter ${CITY_ROWS} cities by a population range`, () => {
    filterRows(cities, cityColumns, [populations]);
  })
  .add(`filter ${CITY_ROWS} cities by countries and population`, () => {
    filterRows(cities, cityColumns, [countries, populations]);
  })
  // About 13,000 distinct names, far more than any column that lists values.
  .add(`list the distinct names of ${CITY_ROWS} cities`, () => {
    distinctValues(cities, cityName, (city) => city.name);
  });

await bench.run();
report(bench);
