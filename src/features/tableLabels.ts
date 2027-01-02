import type {
  DataTableLabels,
  SearchInputLabels,
} from "yet-another-react-table";
import type { Catalog, DomainId } from "../i18n/catalogs/en";

/**
 * The catalog, narrowed to the object the shared table takes. The chrome comes
 * off the common half and the page copy off the named domain. Closing the tag
 * into the locale-sensitive entries here keeps the table's contract at the
 * arity it has always had.
 */
export function buildTableLabels(
  catalog: Catalog,
  domain: DomainId,
  tag: string,
): DataTableLabels {
  const { common } = catalog;
  const copy = catalog[domain];

  return {
    loading: copy.loading,
    empty: copy.empty,
    emptyAnnouncement: copy.emptyAnnouncement,
    results: (shown, total) => copy.results(tag, shown, total),
    caption: (total, sortSummary) => copy.caption(tag, total, sortSummary),
    error: common.error,
    retry: common.retry,
    sortedAnnouncement: common.sortedAnnouncement,
    sortClearedAnnouncement: common.sortClearedAnnouncement,
    unsorted: common.unsorted,
    sortSummary: common.sortSummary,
    columnVisibility: common.columnVisibility,
    exportRows: common.exportRows,
    sorts: {
      control: common.sortControl,
      column: common.sortColumn,
      direction: common.sortDirection,
      none: common.sortNone,
      ascending: common.sortAscending,
      descending: common.sortDescending,
      announcement: common.sortsAnnouncement,
      summary: common.sortsSummary,
    },
    columnWidths: {
      control: common.columnWidths,
      width: common.columnWidth,
      share: (percent) => common.widthShare(tag, percent),
      size: (pixels) => common.widthSize(tag, pixels),
      reset: common.resetWidths,
    },
    filters: {
      panel: common.filterPanel,
      control: common.filterControl,
      find: common.filterFind,
      blank: common.filterBlank,
      values: (columnLabel, values) =>
        common.filterValues(tag, columnLabel, values),
      range: (columnLabel, min, max) =>
        common.filterRange(tag, columnLabel, min, max),
      clearValues: (columnLabel, values) =>
        common.clearValues(tag, columnLabel, values),
      clearRange: (columnLabel, min, max) =>
        common.clearRange(tag, columnLabel, min, max),
      minimum: common.filterMinimum,
      maximum: common.filterMaximum,
      clearAll: common.clearAll,
    },
    pagination: {
      pageSize: common.pageSize,
      navigation: common.paginationNavigation,
      firstPage: common.firstPage,
      previousPage: common.previousPage,
      nextPage: common.nextPage,
      lastPage: common.lastPage,
      pageStatus: (page, totalPages) =>
        common.pageStatus(tag, page, totalPages),
    },
  };
}

/** The search box's own two strings. No tag: neither of them weaves a number. */
export function buildSearchLabels(
  catalog: Catalog,
  domain: DomainId,
): SearchInputLabels {
  return {
    name: catalog.common.searchName,
    placeholder: catalog[domain].searchPlaceholder,
  };
}
