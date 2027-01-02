import type {
  DataTableLabels,
  FilterLabels,
} from "./components/DataTable/DataTable.js";
import type { SortDirection } from "./components/DataTable/tableState.js";
import type { SearchInputLabels } from "./components/SearchInput.js";
import {
  listFormatFor,
  numberFormatFor,
  selectPlural,
  selectRange,
} from "./i18n/format.js";

const TAG = "en";

/** The noun for each plural form English uses, one and other. */
const ROW = { one: "row", other: "rows" };

/** The word each sort direction reads as. */
const DIRECTION: Readonly<Record<SortDirection, string>> = {
  asc: "ascending",
  desc: "descending",
};

/** Several sorts as one phrase, first sort first. */
function sortList(
  sorts: readonly { columnLabel: string; direction: SortDirection }[],
): string {
  return sorts
    .map(
      ({ columnLabel, direction }) => `${columnLabel}, ${DIRECTION[direction]}`,
    )
    .join(", then by ");
}

/** Groups a count the way an English reader expects. */
function count(value: number): string {
  return numberFormatFor(TAG).format(value);
}

/** A column and the values it is filtered to. */
const filterValues: FilterLabels["values"] = (columnLabel, values) =>
  `${columnLabel}: ${listFormatFor(TAG).format(values)}`;

/** A column and the bounds it is filtered to. */
const filterRange: FilterLabels["range"] = (columnLabel, min, max) =>
  `${columnLabel}: ${selectRange(TAG, min, max, {
    atLeast: (low) => `${low} or more`,
    atMost: (high) => `${high} or less`,
    between: (low, high) => `${low} to ${high}`,
  })}`;

/** English table copy. Spread it and override the entries you need. */
export const englishTableLabels: DataTableLabels = {
  loading: "Loading...",
  empty: "No rows found",
  emptyAnnouncement: "No rows found for that search",
  results: (shown, total) =>
    `Showing ${count(shown)} of ${count(total)} ${selectPlural(TAG, total, ROW)}`,
  caption: (total, sortSummary) =>
    `${count(total)} ${selectPlural(TAG, total, ROW)}, ${sortSummary}`,
  error: (message) => `Error: ${message}`,
  retry: "Try again",
  sortedAnnouncement: (columnLabel, direction) =>
    `Sorted by ${columnLabel}, ${DIRECTION[direction]}`,
  sortClearedAnnouncement: "Sort removed",
  unsorted: "not sorted",
  columnVisibility: "Columns",
  exportRows: "Download CSV",
  filters: {
    panel: "Filters",
    control: (columnLabel) => `Filter by ${columnLabel}`,
    find: "Find a value",
    blank: "(blank)",
    values: filterValues,
    range: filterRange,
    clearValues: (columnLabel, values) =>
      `Clear ${filterValues(columnLabel, values)}`,
    clearRange: (columnLabel, min, max) =>
      `Clear ${filterRange(columnLabel, min, max)}`,
    minimum: "Minimum",
    maximum: "Maximum",
    clearAll: "Clear all filters",
  },
  columnWidths: {
    control: "Column widths",
    width: (columnLabel) => `Width of ${columnLabel}`,
    share: (percent) => `${count(percent)} percent`,
    size: (pixels) => `${count(pixels)} pixels`,
    reset: "Reset column widths",
  },
  sortSummary: (columnLabel, direction) =>
    `sorted by ${columnLabel}, ${DIRECTION[direction]}`,
  sorts: {
    control: "Sort",
    column: (position) => `Sort column ${position}`,
    direction: (position) => `Sort direction ${position}`,
    none: "None",
    ascending: "Ascending",
    descending: "Descending",
    announcement: (sorts) => `Sorted by ${sortList(sorts)}`,
    summary: (sorts) => `sorted by ${sortList(sorts)}`,
  },
  pagination: {
    pageSize: "Rows per page",
    navigation: "Pagination",
    firstPage: "First page",
    previousPage: "Previous page",
    nextPage: "Next page",
    lastPage: "Last page",
    pageStatus: (page, totalPages) =>
      `Page ${count(page)} of ${count(totalPages)}`,
  },
};

/** English search box copy. Spread it and override the entries you need. */
export const englishSearchLabels: SearchInputLabels = {
  name: "Search",
  placeholder: "Search the table",
};
