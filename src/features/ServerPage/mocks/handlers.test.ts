import { getResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getFilms } from "../../../api/getFilms";
import { sortRows } from "../../../components/DataTable/sortRows";
import { en } from "../../../i18n/catalogs/en";
import { stubFilmDatasetFetch } from "../../../test/fetchStub";
import { FILM_FIXTURE } from "../../../test/filmFixture";
import { required } from "../../../test/required";
import { buildFilmColumns, filmRowId } from "../../films/filmColumns";
import type { PageAnswer } from "../requestPage";
import { handlers } from "./handlers";

beforeEach(() => {
  stubFilmDatasetFetch();
});

/** The mock server's response to a query, with no worker and no interception. */
async function ask(query: string, using = handlers) {
  const url = new URL(`./api/films?${query}`, window.location.href);
  return required(await getResponse(using, new Request(url)), "a response");
}

/** The page a query names. */
async function page(query: string) {
  return (await (await ask(query)).json()) as PageAnswer;
}

/** The identities of some films, which is enough to compare two orders. */
const ids = (films: readonly { readonly id: string }[]) =>
  films.map(({ id }) => id);

describe("the mock server", () => {
  it("answers a page past the end with the last page, and says which", async () => {
    const answer = await page("page=900");

    expect(answer.rowCount).toBe(FILM_FIXTURE.length);
    expect(answer.page).toBe(Math.ceil(FILM_FIXTURE.length / 10));
    expect(answer.pageSize).toBe(10);
    expect(ids(answer.rows)).toEqual(
      ids(FILM_FIXTURE.slice((answer.page - 1) * 10)),
    );
  });

  it("applies three sorts as the table would", async () => {
    // Title, year and genres are the first, second and fifth columns.
    const columns = buildFilmColumns(en, "en-US");

    const answer = await page("sort=genres&sort=-year&sort=title&size=100");
    // As the loader parses them, which puts each list in order.
    const films = await getFilms();

    expect(ids(answer.rows)).toEqual(
      ids(
        sortRows(
          films,
          [
            { column: columns[4]!, direction: "asc" },
            { column: columns[1]!, direction: "desc" },
            { column: columns[0]!, direction: "asc" },
          ],
          filmRowId,
        ),
      ),
    );
  });

  it("searches the titles", async () => {
    const answer = await page("q=the");

    expect(answer.rowCount).toBe(
      FILM_FIXTURE.filter(({ title }) => title.toLowerCase().includes("the"))
        .length,
    );
  });

  /** The answer's year list. */
  const years = ({ filterValues }: PageAnswer) =>
    required(filterValues[0], "a year list").values;

  /** The years of some films as the list shows them: oldest first, blank last. */
  const yearsOf = (films: typeof FILM_FIXTURE) => [
    ...[...new Set(films.flatMap(({ year }) => year ?? []))]
      .sort((a, b) => a - b)
      .map(String),
    ...(films.some(({ year }) => year === null) ? [""] : []),
  ];

  /** The fixture films a test keeps, as identities in order. */
  const kept = (keep: (film: (typeof FILM_FIXTURE)[number]) => boolean) =>
    ids(FILM_FIXTURE.filter(keep)).sort();

  /** Every film a query matches, as identities in order. */
  async function matched(query: string) {
    const answer = await page(`${query}&size=100`);
    expect(answer.rowCount).toBe(answer.rows.length);
    return ids(answer.rows).sort();
  }

  it("takes two years as alternatives", async () => {
    expect(await matched("filter.year=2011&filter.year=1974")).toEqual(
      kept(({ year }) => year === 2011 || year === 1974),
    );
  });

  it("narrows by a runtime range on top, bounds included", async () => {
    const query =
      "filter.year=2011&filter.year=1974&filter.runtime=min.112&filter.runtime=max.114";

    const found = await matched(query);

    expect(found).toEqual(
      kept(
        ({ year, runtime }) =>
          (year === 2011 || year === 1974) &&
          runtime !== null &&
          runtime >= 112 &&
          runtime <= 114,
      ),
    );
    // The two films sitting on the bounds.
    expect(found).toEqual(expect.arrayContaining(["Q1365", "Q595"]));
  });

  it("puts a film without a runtime in no range", async () => {
    expect(FILM_FIXTURE.some(({ runtime }) => runtime === null)).toBe(true);

    expect(await matched("filter.runtime=min.0")).toEqual(
      kept(({ runtime }) => runtime !== null),
    );
  });

  it("lists a blank year last, as the empty string", async () => {
    expect(FILM_FIXTURE.some(({ year }) => year === null)).toBe(true);

    const answer = await page("");

    expect(answer.filterValues).toEqual([
      { columnId: "year", values: yearsOf(FILM_FIXTURE) },
    ]);
    expect(years(answer).at(-1)).toBe("");
  });

  it("lists the years of the search, not of the runtime range", async () => {
    const searched = FILM_FIXTURE.filter(({ title }) =>
      title.toLowerCase().includes("the"),
    );

    const answer = await page("q=the&filter.runtime=min.200");

    expect(answer.rowCount).toBeLessThan(searched.length);
    expect(years(answer)).toEqual(yearsOf(searched));
  });

  it.each(["locale=xx", "locale=%00"])(
    "answers %s in the base order",
    async (query) => {
      const response = await ask(query);

      expect(response.status).toBe(200);
      expect(ids(((await response.json()) as PageAnswer).rows)).toEqual(
        ids(FILM_FIXTURE.slice(0, 10)),
      );
    },
  );

  it("answers a request told to fail with a 503, before any work", async () => {
    // A fresh graph with no dataset, so a handler that did any work would answer 500.
    vi.resetModules();
    const fresh = await import("./handlers");
    const download = vi.spyOn(globalThis, "fetch");

    const response = await ask("fail=1", fresh.handlers);

    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
    expect(download).not.toHaveBeenCalled();
  });

  it("answers with an error status when the dataset cannot be downloaded", async () => {
    // A fresh graph, because a loader that has succeeded never downloads again.
    vi.resetModules();
    const fresh = await import("./handlers");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 404 }),
    );

    expect((await ask("", fresh.handlers)).status).toBe(500);
  });
});

describe("the mock server's delay", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Asks on a faked clock, the dataset already in, and notes the answer. */
  async function timed(query: string) {
    await ask("");
    vi.useFakeTimers();
    let answered = false;
    const response = ask(query).then((value) => {
      answered = true;
      return value;
    });
    return { response, answered: () => answered };
  }

  it.each([
    ["delay=250", 250],
    ["delay=10000", 10_000],
    ["delay=250&fail=1", 250],
  ])("answers %s after that long and not before", async (query, ms) => {
    const { response, answered } = await timed(query);

    await vi.advanceTimersByTimeAsync(ms - 1);
    expect(answered()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await response;
    expect(answered()).toBe(true);
  });

  it.each([
    "delay=-5",
    "delay=abc",
    "delay=1e9",
    "delay=10001",
    "delay=2.5",
    "delay=",
    "",
  ])("answers %j with no wait", async (query) => {
    const { response, answered } = await timed(query);

    await vi.advanceTimersByTimeAsync(0);

    expect(answered()).toBe(true);
    expect((await response).status).toBe(200);
  });
});
