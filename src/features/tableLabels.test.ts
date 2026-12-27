import { describe, expect, it } from "vitest";

import { es } from "../i18n/catalogs/es";
import { fr } from "../i18n/catalogs/fr";
import { en } from "../i18n/catalogs/en";
import { numberFormatFor } from "../i18n/format";
import { required } from "../test/required";
import { buildSearchLabels, buildTableLabels } from "./tableLabels";

describe("buildTableLabels", () => {
  it("carries the catalog's plain entries through untouched", () => {
    const labels = buildTableLabels(en, "cities", "en-US");

    expect(labels.loading).toBe(en.cities.loading);
    expect(labels.empty).toBe(en.cities.empty);
    expect(labels.emptyAnnouncement).toBe(en.cities.emptyAnnouncement);
    expect(labels.retry).toBe(en.common.retry);
    expect(labels.sortClearedAnnouncement).toBe(
      en.common.sortClearedAnnouncement,
    );
    expect(labels.unsorted).toBe(en.common.unsorted);
  });

  it("names the column control in the catalog's language", () => {
    expect(buildTableLabels(en, "cities", "en-US").columnVisibility).toBe(
      "Columns",
    );
    expect(buildTableLabels(fr, "films", "fr-FR").columnVisibility).toBe(
      "Colonnes",
    );
  });

  it.each([
    [
      en,
      "en-US",
      [
        "Column widths",
        "Width of City",
        "40 percent",
        "240 pixels",
        "Reset column widths",
      ],
    ],
    [
      fr,
      "fr-FR",
      [
        "Largeur des colonnes",
        "Largeur de la colonne City",
        "40 pour cent",
        "240 pixels",
        "Réinitialiser la largeur des colonnes",
      ],
    ],
  ])("carries the width strings (%#)", (catalog, tag, expected) => {
    const widths = required(
      buildTableLabels(catalog, "cities", tag).columnWidths,
      "the width labels",
    );

    expect([
      widths.control,
      widths.width("City"),
      widths.share(40),
      widths.size(240),
      widths.reset,
    ]).toEqual(expected);
  });

  it.each([
    [
      en,
      "en-US",
      [
        "Sort",
        "Sort column 2",
        "Sort direction 2",
        "None",
        "Ascending",
        "Descending",
      ],
      "Table sorted by City in ascending order, then by Country in descending order",
      "sorted by City ascending, then by Country descending",
    ],
    [
      es,
      "es-ES",
      [
        "Ordenar",
        "Columna de orden 2",
        "Dirección de orden 2",
        "Ninguna",
        "Ascendente",
        "Descendente",
      ],
      "Tabla ordenada por City en orden ascendente, luego por Country en orden descendente",
      "ordenada por City en orden ascendente, luego por Country en orden descendente",
    ],
    [
      fr,
      "fr-FR",
      [
        "Trier",
        "Colonne de tri 2",
        "Sens du tri 2",
        "Aucune",
        "Croissant",
        "Décroissant",
      ],
      "Tableau trié par City en ordre croissant, puis par Country en ordre décroissant",
      "trié par City en ordre croissant, puis par Country en ordre décroissant",
    ],
  ])(
    "carries the sort strings (%#)",
    (catalog, tag, words, announcement, summary) => {
      const sorts = required(
        buildTableLabels(catalog, "cities", tag).sorts,
        "the sort labels",
      );
      const two = [
        { columnLabel: "City", direction: "asc" },
        { columnLabel: "Country", direction: "desc" },
      ] as const;

      expect([
        sorts.control,
        sorts.column(2),
        sorts.direction(2),
        sorts.none,
        sorts.ascending,
        sorts.descending,
      ]).toEqual(words);
      expect(sorts.announcement(two)).toBe(announcement);
      expect(sorts.summary(two)).toBe(summary);
    },
  );

  it("states three sorts in order", () => {
    const sorts = required(
      buildTableLabels(en, "cities", "en-US").sorts,
      "the sort labels",
    );

    expect(
      sorts.summary([
        { columnLabel: "Country", direction: "asc" },
        { columnLabel: "Capital", direction: "desc" },
        { columnLabel: "City", direction: "asc" },
      ]),
    ).toBe(
      "sorted by Country ascending, then by Capital descending, then by City ascending",
    );
  });

  // The two function-valued entries are where the catalog and the table disagree
  // about arity. The catalog takes the resolved tag first so a number or a
  // plural can move behind the entry later, and the table takes only what it
  // knows. Closing the tag in here keeps those two contracts apart.
  it("closes the resolved tag into the entries the table calls", () => {
    const labels = buildTableLabels(en, "cities", "en-US");

    expect(labels.results(25, 500)).toBe(en.cities.results("en-US", 25, 500));
    expect(labels.caption(500, "not sorted")).toBe(
      en.cities.caption("en-US", 500, "not sorted"),
    );
  });

  it("keeps the wording the table shipped with", () => {
    const labels = buildTableLabels(en, "cities", "en-US");

    expect(labels.results(25, 500)).toBe(
      "Showing 25 cities out of 500 total results",
    );
    expect(labels.caption(500, "not sorted")).toBe(
      "City data with 500 entries, currently not sorted",
    );
    expect(labels.error("it went wrong")).toBe("Error: it went wrong");
    expect(labels.sortedAnnouncement("City", "asc")).toBe(
      "Table sorted by City in ascending order",
    );
    expect(labels.sortSummary("City", "desc")).toBe(
      "sorted by City descending",
    );
  });

  // There is one builder because the domain decides the page copy and nothing
  // more. A second near-copy differing only in which keys it read is what the
  // split catalog rules out.
  it("takes the page copy from the domain it is given and the chrome from neither", () => {
    const cities = buildTableLabels(en, "cities", "en-US");
    const films = buildTableLabels(en, "films", "en-US");

    expect(films.loading).toBe(en.films.loading);
    expect(films.empty).toBe(en.films.empty);
    expect(films.caption(500, "not sorted")).toBe(
      en.films.caption("en-US", 500, "not sorted"),
    );
    expect(films.loading).not.toBe(cities.loading);

    expect(films.retry).toBe(cities.retry);
    expect(films.unsorted).toBe(cities.unsorted);
    expect(films.pagination.nextPage).toBe(cities.pagination.nextPage);
  });

  // The page controls' strings are a slice of one object, because the table
  // hands them on without rendering them and two objects would be two things to
  // keep in step.
  it("nests the page controls' strings inside the table's own", () => {
    const labels = buildTableLabels(en, "cities", "en-US");

    expect(labels.pagination.pageSize).toBe(en.common.pageSize);
    expect(labels.pagination.navigation).toBe(en.common.paginationNavigation);
    expect(labels.pagination.firstPage).toBe(en.common.firstPage);
    expect(labels.pagination.previousPage).toBe(en.common.previousPage);
    expect(labels.pagination.nextPage).toBe(en.common.nextPage);
    expect(labels.pagination.lastPage).toBe(en.common.lastPage);
    expect(labels.pagination.pageStatus(2, 3)).toBe("Page 2 of 3");
  });

  // The page numbers are grouped by the tag closed in here, which is why that
  // entry is a function and not a template. Both expectations are computed
  // through the platform, because the French group separator is a narrow
  // no-break space and a typed literal holding an ordinary one fails on a
  // difference no terminal renders.
  it("groups the page numbers on the tag it was built with", () => {
    const labels = buildTableLabels(fr, "cities", "fr-FR");
    const grouped = numberFormatFor("fr-FR").format(1234);

    expect(grouped).not.toBe("1234");
    expect(labels.pagination.pageStatus(1, 1234)).toContain(grouped);
    expect(labels.pagination.pageStatus(1, 1234)).toBe(
      fr.common.pageStatus("fr-FR", 1, 1234),
    );
  });
});

describe("buildSearchLabels", () => {
  // The accessible name is the same word on both pages and the placeholder is
  // not, so one entry comes off the common half and one off the domain. No tag,
  // because neither of them weaves a number.
  it("names the box in common and places its hint per domain", () => {
    const cities = buildSearchLabels(en, "cities");
    const films = buildSearchLabels(en, "films");

    expect(cities.name).toBe(en.common.searchName);
    expect(films.name).toBe(cities.name);

    expect(cities.placeholder).toBe(en.cities.searchPlaceholder);
    expect(films.placeholder).toBe(en.films.searchPlaceholder);
    expect(films.placeholder).not.toBe(cities.placeholder);
  });
});

describe("buildTableLabels filters", () => {
  /** The filter strings a catalog gives the cities table. */
  const filtersOf = (catalog: typeof en, tag: string) =>
    required(
      buildTableLabels(catalog, "cities", tag).filters,
      "the filter labels",
    );

  it("closes the resolved tag into the filter sentences", () => {
    const filters = filtersOf(fr, "fr-FR");

    expect(filters.control).toBe(fr.common.filterControl);
    expect(filters.find).toBe("Rechercher une valeur");
    expect(filters.blank).toBe("(vide)");
    expect(filters.minimum).toBe(fr.common.filterMinimum);
    expect(filters.maximum).toBe(fr.common.filterMaximum);
    expect(filtersOf(es, "es-ES").minimum).toBe("Mínimo");
    expect(filtersOf(es, "es-ES").maximum).toBe("Máximo");
    expect(filters.clearAll).toBe("Effacer tous les filtres");
    expect(filters.clearValues("Pays", ["Japon"])).toBe(
      "Effacer Pays\u202F: Japon",
    );
    expect(filters.values("Pays", ["Japon"])).toBe("Pays\u202F: Japon");
    expect(filters.range("Population", 1000000, undefined)).toBe(
      fr.common.filterRange("fr-FR", "Population", 1000000, undefined),
    );
    expect([
      filtersOf(en, "en-US").panel,
      filtersOf(es, "es-ES").panel,
      filters.panel,
    ]).toEqual(["Filters", "Filtros", "Filtres"]);
    expect(filters.clearRange("Population", 1000000, undefined)).toBe(
      fr.common.clearRange("fr-FR", "Population", 1000000, undefined),
    );
  });

  it.each([
    [es, "es-ES", "o más", "o menos", /de 1 a 2/],
    [fr, "fr-FR", "ou plus", "ou moins", /de 1 à 2/],
    [en, "en-US", "or more", "or less", /1 to 2/],
  ])("words each shape of range (%#)", (catalog, tag, more, less, between) => {
    const filters = filtersOf(catalog, tag);

    expect(filters.clearRange("P", 1, undefined)).toContain(`1 ${more}`);
    expect(filters.clearRange("P", undefined, 2)).toContain(`2 ${less}`);
    expect(filters.clearRange("P", 1, 2)).toMatch(between);
  });
});
