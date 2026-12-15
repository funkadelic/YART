// The search filter and the dataset parse. Needs the asset hook, so run it
// through `npm run bench`.

import { withCodSpeed } from "@codspeed/tinybench-plugin";
import { Bench } from "tinybench";

import { getCities } from "../src/api/getCities";
import { getFilms } from "../src/api/getFilms";
import { parseFilmRows } from "../src/data/films/films";
import { parseCityRows } from "../src/data/worldcities/cities";
import { cityRows, filmRows } from "./fixtures";
import { report } from "./harness";

/** Each shipped dataset's full size, which every committed search filters. */
const CITY_ROWS = 50_250;
const FILM_ROWS = 8_945;

/** Shapes records like the asset. The loader rejects them if the fixtures' key order drifts. */
function envelope(records: readonly object[]) {
  return {
    columns: Object.keys(records[0] ?? {}),
    rows: records.map((record) => Object.values(record) as unknown[]),
  };
}

const cities = envelope(cityRows(CITY_ROWS));
const films = envelope(filmRows(FILM_ROWS));

// Serves the fixtures to both loaders, which fetch once and cache.
globalThis.fetch = (url) =>
  Promise.resolve(
    Response.json(
      typeof url === "string" && url.includes("films.json") ? films : cities,
    ),
  );

/** Fails the run if a term stops matching what its task name claims. */
async function assertMatches(
  search: Promise<readonly unknown[]>,
  some: boolean,
): Promise<void> {
  const { length } = await search;
  if (length > 0 !== some) throw new Error(`unexpected match count: ${length}`);
}

// Also loads both datasets up front, so the search tasks measure only the filter.
await assertMatches(getCities({ searchTerm: "san" }), true);
await assertMatches(getCities({ searchTerm: "zzz" }), false);
await assertMatches(getFilms({ searchTerm: "san" }), true);

const bench = withCodSpeed(new Bench());

bench
  .add(`search ${CITY_ROWS} cities for a common term`, async () => {
    await getCities({ searchTerm: "san" });
  })
  // Nothing matches, so every key is scanned to its end.
  .add(`search ${CITY_ROWS} cities for a term matching nothing`, async () => {
    await getCities({ searchTerm: "zzz" });
  })
  .add(`search ${FILM_ROWS} films for a common term`, async () => {
    await getFilms({ searchTerm: "san" });
  })
  .add(`parse ${CITY_ROWS} city rows`, () => {
    parseCityRows(cities.rows);
  })
  .add(`parse ${FILM_ROWS} film rows`, () => {
    parseFilmRows(films.rows);
  });

await bench.run();
report(bench);
