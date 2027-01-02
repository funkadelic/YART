import type { DatasetErrorCode } from "../../data/loadEnvelope";
import {
  listFormatFor,
  numberFormatFor,
  selectPlural,
  selectRange,
} from "../format";

/**
 * The nouns the woven sentences pluralize, total over the two categories
 * English reports, so there is no branch the coverage gate cannot cover.
 */
const CITY = { one: "city", other: "cities" };
const FILM = { one: "film", other: "films" };
const RESULT = { one: "result", other: "results" };
const ENTRY = { one: "entry", other: "entries" };

/** Declared here, because a catalog must not learn about tables. */
export type SortedDirection = "asc" | "desc";

/** One of several sorts, as the sentences take it. */
export interface SortedColumn {
  readonly columnLabel: string;
  readonly direction: SortedDirection;
}

/** A record, because "ascend" plus "ing" is one language only. */
const DIRECTION: Readonly<Record<SortedDirection, string>> = {
  asc: "ascending",
  desc: "descending",
};

/** A column and the values it is filtered to. */
function filterValues(
  tag: string,
  columnLabel: string,
  values: readonly string[],
): string {
  return `${columnLabel}: ${listFormatFor(tag).format(values)}`;
}

/** A column and the bounds it is filtered to. */
function filterRange(
  tag: string,
  columnLabel: string,
  min: number | undefined,
  max: number | undefined,
): string {
  return `${columnLabel}: ${selectRange(tag, min, max, {
    atLeast: (low) => `${low} or more`,
    atMost: (high) => `${high} or less`,
    between: (low, high) => `${low} to ${high}`,
  })}`;
}

/** Several sorts as one phrase, first sort first. */
function sortList(sorts: readonly SortedColumn[]): string {
  return sorts
    .map(
      ({ columnLabel, direction }) => `${columnLabel} ${DIRECTION[direction]}`,
    )
    .join(", then by ");
}

/**
 * One sentence per failure code, total over the code union, so a new code fails
 * the type check and no branch is left the coverage gate cannot reach.
 */
export type DatasetErrorText = Readonly<
  Record<DatasetErrorCode, (tag: string, detail: number) => string>
>;

/**
 * What both domain blocks carry. The columns record is keyed loosely because the
 * two domains have different columns; every other key is identical by
 * construction, so a films entry missing from a translated catalog is a
 * compile error.
 */
export interface DomainCatalog {
  readonly appTitle: string;
  readonly nav: string;
  readonly renderFailure: string;
  readonly attribution: (source: string, license: string) => string;
  readonly loading: string;
  readonly empty: string;
  readonly emptyAnnouncement: string;
  readonly results: (tag: string, shown: number, total: number) => string;
  readonly caption: (tag: string, total: number, sortSummary: string) => string;
  readonly searchPlaceholder: string;
  readonly datasetError: DatasetErrorText;
  readonly columns: Readonly<Record<string, string>>;
}

const CITY_ERROR_TEXT: DatasetErrorText = {
  transport: () =>
    "The city data could not be downloaded. Check your connection and try again.",
  status: (tag, status) =>
    `The city data could not be downloaded (status ${numberFormatFor(tag).format(status)}).`,
  invalid: () => "The city data could not be read.",
  unexpected: () => "An unexpected error occurred.",
};

/**
 * Written out in full. Deriving these from the city set by passing the noun as
 * an argument would make the caller decide grammar one layer too early, and
 * gender and agreement break that in Spanish and French.
 */
const FILM_ERROR_TEXT: DatasetErrorText = {
  transport: () =>
    "The film data could not be downloaded. Check your connection and try again.",
  status: (tag, status) =>
    `The film data could not be downloaded (status ${numberFormatFor(tag).format(status)}).`,
  invalid: () => "The film data could not be read.",
  unexpected: () => "An unexpected error occurred.",
};

/** An entry takes the tag only when it groups a number or picks a plural. */
export const en = {
  // The chrome, which names no domain and is read by every page unchanged.
  common: {
    themeGroup: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    themeSystem: "System",
    languageName: "Language",
    languageSystem: "System",
    datasetNav: "Datasets",
    renderFailureRetry: "Show it again",
    error: (message: string) => `Error: ${message}`,
    retry: "Try again",
    sortedAnnouncement: (columnLabel: string, direction: SortedDirection) =>
      `Table sorted by ${columnLabel} in ${DIRECTION[direction]} order`,
    sortClearedAnnouncement: "Table sort cleared",
    unsorted: "not sorted",
    sortSummary: (columnLabel: string, direction: SortedDirection) =>
      `sorted by ${columnLabel} ${DIRECTION[direction]}`,
    sortControl: "Sort",
    sortColumn: (position: number) => `Sort column ${position}`,
    sortDirection: (position: number) => `Sort direction ${position}`,
    sortNone: "None",
    sortAscending: "Ascending",
    sortDescending: "Descending",
    sortsAnnouncement: (sorts: readonly SortedColumn[]) =>
      `Table sorted by ${sorts
        .map(
          ({ columnLabel, direction }) =>
            `${columnLabel} in ${DIRECTION[direction]} order`,
        )
        .join(", then by ")}`,
    sortsSummary: (sorts: readonly SortedColumn[]) =>
      `sorted by ${sortList(sorts)}`,
    pageSize: "Per page:",
    paginationNavigation: "Table pagination navigation",
    firstPage: "Go to first page",
    previousPage: "Go to previous page",
    nextPage: "Go to next page",
    lastPage: "Go to last page",
    searchName: "Search",
    columnVisibility: "Columns",
    exportRows: "Download CSV",
    columnWidths: "Column widths",
    columnWidth: (columnLabel: string) => `Width of ${columnLabel}`,
    widthShare: (tag: string, percent: number) =>
      `${numberFormatFor(tag).format(percent)} percent`,
    widthSize: (tag: string, pixels: number) =>
      `${numberFormatFor(tag).format(pixels)} pixels`,
    resetWidths: "Reset column widths",
    filterPanel: "Filters",
    filterControl: (columnLabel: string) => `Filter by ${columnLabel}`,
    filterFind: "Find a value",
    filterBlank: "(blank)",
    filterValues,
    filterRange,
    clearValues: (
      tag: string,
      columnLabel: string,
      values: readonly string[],
    ) => `Clear ${filterValues(tag, columnLabel, values)}`,
    clearRange: (
      tag: string,
      columnLabel: string,
      min: number | undefined,
      max: number | undefined,
    ) => `Clear ${filterRange(tag, columnLabel, min, max)}`,
    filterMinimum: "Minimum",
    filterMaximum: "Maximum",
    clearAll: "Clear all filters",
    pageStatus: (tag: string, page: number, totalPages: number) => {
      const number = numberFormatFor(tag);

      return `Page ${number.format(page)} of ${number.format(totalPages)}`;
    },
    // Joining a list is a rule of the language and not a fact about films, so
    // it sits here and no cell writes a separator of its own.
    list: (tag: string, values: readonly string[]) =>
      listFormatFor(tag).format(values),
  },
  cities: {
    appTitle: "City List",
    nav: "Cities",
    renderFailure:
      "This part of the page could not be displayed. The city data is still loaded, so showing it again may work.",
    attribution: (source: string, license: string) =>
      `City data from ${source}, licensed ${license}. Modified: unused columns removed, rows ordered by population.`,
    loading: "Downloading the city data...",
    empty: "No cities found",
    emptyAnnouncement: "No cities found for that search or filter",
    results: (tag: string, shown: number, total: number) => {
      const number = numberFormatFor(tag);

      return `Showing ${number.format(shown)} ${selectPlural(tag, shown, CITY)} out of ${number.format(total)} total ${selectPlural(tag, total, RESULT)}`;
    },
    caption: (tag: string, total: number, sortSummary: string) =>
      `City data with ${numberFormatFor(tag).format(total)} ${selectPlural(tag, total, ENTRY)}, currently ${sortSummary}`,
    searchPlaceholder: "Search for a city",
    datasetError: CITY_ERROR_TEXT,
    columns: {
      name: "City",
      country: "Country",
      capital: "Capital",
      countryIso3: "Country Code",
      population: "Population",
    },
  } satisfies DomainCatalog,
  films: {
    appTitle: "Film List",
    nav: "Films",
    renderFailure:
      "This part of the page could not be displayed. The film data is still loaded, so showing it again may work.",
    // A courtesy, and the sentence says so. CC0 requires no attribution at
    // all, and the upstream data access page asks for the mention without
    // demanding it.
    attribution: (source: string, license: string) =>
      `Film data from ${source}, released under ${license}. Credited as a courtesy, since none is required. Modified: unused bindings dropped, multi-valued properties collapsed to arrays, rows limited by sitelink count.`,
    loading: "Downloading the film data...",
    empty: "No films found",
    emptyAnnouncement: "No films found for that search",
    results: (tag: string, shown: number, total: number) => {
      const number = numberFormatFor(tag);

      return `Showing ${number.format(shown)} ${selectPlural(tag, shown, FILM)} out of ${number.format(total)} total ${selectPlural(tag, total, RESULT)}`;
    },
    caption: (tag: string, total: number, sortSummary: string) =>
      `Film data with ${numberFormatFor(tag).format(total)} ${selectPlural(tag, total, ENTRY)}, currently ${sortSummary}`,
    searchPlaceholder: "Search for a film",
    datasetError: FILM_ERROR_TEXT,
    columns: {
      title: "Title",
      year: "Year",
      runtime: "Runtime",
      directors: "Directors",
      genres: "Genres",
      countries: "Countries",
    },
  } satisfies DomainCatalog,
  // A page and not a dataset, so it is no DomainCatalog.
  server: {
    appTitle: "Server Mode",
    nav: "Server mode",
    renderFailure:
      "This part of the page could not be displayed. Showing it again may work.",
    emptyAnnouncement: "No films found for that search or filter",
    controls: "Mock server",
    delay: "Response delay",
    delayOption: (tag: string, ms: number) =>
      `${numberFormatFor(tag).format(ms)} ms`,
    failNext: "Fail the next request",
    retries: (tag: string, count: number) =>
      `Retries: ${numberFormatFor(tag).format(count)}.`,
    canceled: (tag: string, count: number) =>
      `Canceled requests: ${numberFormatFor(tag).format(count)}.`,
  },
};

/** Derived from the base, so a missing key in another catalog fails to type. */
export type Catalog = typeof en;

/** Every page, each with its own title, nav label and fallback sentence. */
export type PageId = Exclude<keyof Catalog, "common">;

/** The pages that are a dataset. The server page borrows the films copy. */
export type DomainId = Exclude<PageId, "server">;
