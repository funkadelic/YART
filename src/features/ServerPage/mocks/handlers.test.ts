import { getResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
