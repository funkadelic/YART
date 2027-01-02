import { describe, it, expect } from "vitest";

import type { Film } from "../../api/getFilms";
import { en } from "../../i18n/catalogs/en";
import { collatorFor } from "../../i18n/format";
import { resolveLocale } from "../../i18n/resolveLocale";
import { FILM_FIXTURE } from "../../test/filmFixture";
import { required } from "../../test/required";
import { buildFilmColumns, filmRowId } from "./filmColumns";
import type { SortDirection } from "../../components/DataTable/tableState";

/** The tag the base build uses, so the collator here is the one the columns hold. */
const TAG = resolveLocale("en", []).tag;

const COLUMNS = buildFilmColumns(en, TAG);

/** Looked up by id, so a reordered array does not silently pass. */
function column(id: string) {
  return required(
    COLUMNS.find((candidate) => candidate.id === id),
    `a ${id} column`,
  );
}

/** A row whose fields are stated only where the case under test reads them. */
function film(overrides: Partial<Film>): Film {
  return {
    id: "Q1",
    title: "A Film",
    year: 2000,
    runtime: 100,
    directors: [],
    genres: [],
    countries: [],
    ...overrides,
  };
}

/** Only the sign is asserted: a comparison's magnitude is unspecified. */
function order(id: string, a: Film, b: Film, direction: SortDirection) {
  return Math.sign(column(id).compare(a, b, direction));
}

describe("buildFilmColumns", () => {
  it("downloads a list as one field and a runtime as plain minutes", () => {
    const list = ["Doe, Jane", "Roe"];
    const row = film({
      directors: list,
      genres: list,
      countries: list,
      runtime: 112,
    });

    for (const id of ["directors", "genres", "countries"]) {
      expect(column(id).exportValue?.(row)).toBe("Doe, Jane; Roe");
    }
    expect(column("runtime").exportValue?.(row)).toBe(112);
  });

  it("builds the six columns the film row type has fields for", () => {
    expect(COLUMNS.map((candidate) => candidate.id)).toEqual([
      "title",
      "year",
      "runtime",
      "directors",
      "genres",
      "countries",
    ]);
  });

  // The flag is presentational only, buying end alignment and tabular figures.
  // A multi-valued column is text and keeps the start alignment that follows
  // the reading direction.
  it("marks the two numeric columns and leaves the multi-valued ones alone", () => {
    const numeric = COLUMNS.filter((candidate) => candidate.numeric);

    expect(numeric.map((candidate) => candidate.id)).toEqual([
      "year",
      "runtime",
    ]);
  });
});

describe("the title column", () => {
  it("sorts a digit run by its value", () => {
    const title = column("title");
    const second = film({ title: "Part 2" });
    const tenth = film({ title: "Part 10" });

    expect(title.compare(second, tenth, "asc")).toBeLessThan(0);
  });
});

describe("the multi-valued cells", () => {
  it("joins the values through the catalog rather than a separator of its own", () => {
    const values = ["France", "Italy", "Spain"];
    const row = film({ countries: values });

    expect(column("countries").renderCell(row)).toBe(
      en.common.list(TAG, values),
    );
  });

  it("paints an empty cell for a film with no recorded genre", () => {
    expect(column("genres").renderCell(film({ genres: [] }))).toBe("");
  });
});

// Driven over all three, because the defect this covers was the comparator
// being given to one of the three columns that need it while the other two
// silently kept the default.
const MULTI_VALUED = ["directors", "genres", "countries"] as const;

describe.each(MULTI_VALUED)("the %s comparator", (id) => {
  const one = film({ [id]: ["beta"] });
  const two = film({ [id]: ["alpha", "gamma"] });
  const none = film({ [id]: [] });

  it("orders by the joined text rather than by how many values there are", () => {
    // The pair the length-first ordering got wrong, one value that reads later
    // against two that read earlier. Length would put the single value first.
    expect(order(id, one, two, "asc")).toBe(1);
    expect(order(id, one, two, "desc")).toBe(-1);
  });

  it("orders equal-length lists the way the collator does", () => {
    const collator = collatorFor(TAG);
    const other = film({ [id]: ["alpha", "delta"] });

    const collated = Math.sign(collator.compare("alpha gamma", "alpha delta"));

    expect(order(id, two, other, "asc")).toBe(collated);
    expect(order(id, two, other, "desc")).toBe(-collated);
  });

  // The case the default comparator gets wrong. An empty array is not blank by
  // the shared definition, so it would sort among the letters and never last.
  it("sorts a film with no recorded value last in both directions", () => {
    expect(order(id, none, two, "asc")).toBe(1);
    expect(order(id, none, two, "desc")).toBe(1);
    expect(order(id, two, none, "asc")).toBe(-1);
    expect(order(id, two, none, "desc")).toBe(-1);
  });

  // Identity, because negated zero is equal to zero without being the same
  // value, and that difference is what an equality check downstream reads.
  it("returns positive zero for two films with no recorded value", () => {
    expect(Object.is(column(id).compare(none, none, "desc"), 0)).toBe(true);
  });

  it("returns positive zero for two films with the same values", () => {
    const same = film({ [id]: [...two[id]] });

    expect(Object.is(column(id).compare(two, same, "desc"), 0)).toBe(true);
  });
});

describe("the collated ordering", () => {
  // Two real titles whose collated order is not their code-unit order. The
  // ligature collates as the two letters it joins and sorts above the point its
  // single code unit would put it.
  const LIGATURE = required(
    FILM_FIXTURE.find((candidate) => candidate.title.startsWith("Æ")),
    "a fixture title beginning with a ligature",
  );
  const PLAIN = required(
    FILM_FIXTURE.find((candidate) => candidate.title === "Avatar"),
    "the fixture title Avatar",
  );

  it("orders titles the way the collator does rather than by code unit", () => {
    const collator = collatorFor(TAG);
    const collated = Math.sign(collator.compare(LIGATURE.title, PLAIN.title));

    expect(order("title", LIGATURE, PLAIN, "asc")).toBe(collated);
    expect(collated).not.toBe(Math.sign(LIGATURE.title < PLAIN.title ? -1 : 1));
  });
});

describe("the two numeric columns", () => {
  const YEARS = FILM_FIXTURE.map((candidate) => candidate.year).filter(
    (year): year is number => year !== null,
  );
  const EARLIEST = Math.min(...YEARS);
  const LATEST = Math.max(...YEARS);

  it("sorts a film with no recorded year last in both directions", () => {
    const absent = film({ year: null });
    const present = film({ year: EARLIEST });

    expect(order("year", absent, present, "asc")).toBe(1);
    expect(order("year", absent, present, "desc")).toBe(1);
  });

  it("sorts a film with no recorded runtime last in both directions", () => {
    const absent = film({ runtime: null });
    const present = film({ runtime: 1 });

    expect(order("runtime", absent, present, "asc")).toBe(1);
    expect(order("runtime", absent, present, "desc")).toBe(1);
  });

  it("orders the earliest and the latest year against their neighbors", () => {
    expect(
      order(
        "year",
        film({ year: EARLIEST }),
        film({ year: EARLIEST + 1 }),
        "asc",
      ),
    ).toBe(-1);
    expect(
      order("year", film({ year: LATEST }), film({ year: LATEST - 1 }), "asc"),
    ).toBe(1);
    expect(
      order("year", film({ year: EARLIEST }), film({ year: LATEST }), "asc"),
    ).toBe(-1);
  });

  // Kept as it was published, so it has to compare as the fraction it is and
  // not as either integer beside it.
  it("orders a fractional runtime between the two integers it lies between", () => {
    const fractional = required(
      FILM_FIXTURE.find(
        (candidate) =>
          candidate.runtime !== null && !Number.isInteger(candidate.runtime),
      ),
      "a fixture row with a fractional runtime",
    );
    const minutes = required(fractional.runtime ?? undefined, "its runtime");

    expect(
      order(
        "runtime",
        film({ runtime: Math.floor(minutes) }),
        fractional,
        "asc",
      ),
    ).toBe(-1);
    expect(
      order(
        "runtime",
        fractional,
        film({ runtime: Math.ceil(minutes) }),
        "asc",
      ),
    ).toBe(-1);
  });
});

describe("the film row identity", () => {
  it("is the identifier the row carries", () => {
    expect(filmRowId(film({ id: "Q42" }))).toBe("Q42");
  });

  // React reuses DOM nodes across rows that share an identity, and the sort
  // tiebreak stops being stable, so the whole fixture is checked for collisions.
  it("stays unique across the fixture", () => {
    expect(new Set(FILM_FIXTURE.map(filmRowId)).size).toBe(FILM_FIXTURE.length);
  });
});
