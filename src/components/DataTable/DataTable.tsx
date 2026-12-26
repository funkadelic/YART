import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";
import type { Column } from "./column.js";
import type { ColumnWidths } from "./columnWidths.js";
import { activeFilters, filterRows } from "./filterRows.js";
import {
  effectiveHiddenIds,
  effectiveSorts,
  laterSortsKey,
  toggledSorts,
  type ColumnFilter,
  type ColumnSort,
  type TableState,
  type SortDirection,
} from "./tableState.js";
import { TableHead } from "./TableHead.js";
import { TableBody } from "./TableBody.js";
import { ColumnVisibility } from "./ColumnVisibility.js";
import {
  ColumnWidthPanel,
  type ColumnWidthLabels,
} from "./ColumnWidthPanel.js";
import { ColumnFilters, type FilterLabels } from "./ColumnFilters.js";
import { SortPanel, type SortedColumn, type SortLabels } from "./SortPanel.js";
import { Pagination, type PaginationLabels } from "./Pagination.js";
import { useColumnWidths } from "./useColumnWidths.js";
import { useInlineOverflow } from "../../hooks/useInlineOverflow.js";
import { useSortedRows } from "../../hooks/useSortedRows.js";
import { paginate } from "../paginate.js";
import styles from "./DataTable.module.scss";

export type { ColumnWidthLabels, FilterLabels, PaginationLabels, SortLabels };

/**
 * The one header row this table renders. ARIA counts it in aria-rowcount and
 * numbers it as row one, so every body row sits one place after it.
 */
const HEADER_ROW_COUNT = 1;

/** Entries that weave a value take the value, never an assembled word. */
export interface DataTableLabels {
  /** Shown in place of the whole view until the rows have arrived once. */
  readonly loading: string;
  /** Replaces the table when a search matched nothing. */
  readonly empty: string;
  /** What the results region announces for that same empty result. */
  readonly emptyAnnouncement: string;
  /** The rendered count and the matched count, as a sentence. */
  readonly results: (shown: number, total: number) => string;
  /** The row count and an already-composed description of the sort. */
  readonly caption: (total: number, sortSummary: string) => string;
  /** The failure, with the message the request produced woven into it. */
  readonly error: (message: string) => string;
  /** Names the control that reissues a failed request. */
  readonly retry: string;
  /** What the sort region announces once a column is sorted. */
  readonly sortedAnnouncement: (
    columnLabel: string,
    direction: SortDirection,
  ) => string;
  /** What it announces when a sort is taken off again. */
  readonly sortClearedAnnouncement: string;
  /** The caption's phrase for a table nothing is sorted by. */
  readonly unsorted: string;
  /** The caption's phrase for a table sorted by a column. */
  readonly sortSummary: (
    columnLabel: string,
    direction: SortDirection,
  ) => string;
  /** Names the column control, shown only with onHiddenColumnsChange too. */
  readonly columnVisibility?: string | undefined;
  /** The filter controls' strings, shown only with onFiltersChange too. */
  readonly filters?: FilterLabels | undefined;
  /** The width controls' strings, shown only with onColumnWidthsChange too. */
  readonly columnWidths?: ColumnWidthLabels | undefined;
  /** Strings for several sorts, used only with onSortsChange too. */
  readonly sorts?: SortLabels | undefined;
  /** Handed on whole to the page controls below the table. */
  readonly pagination: PaginationLabels;
}

/** The props the table takes; every string of its own UI arrives through `labels`, while headers and cells come from `columns`. */
export interface DataTableProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly columns: readonly Column<T, Id>[];
  /**
   * Must be injective: it keys the rows and breaks ties in the sort. Keep its
   * identity stable, since a new one restarts the sort.
   */
  readonly getRowId: (row: T) => string;
  // The id is read off the column array above and only checked here. Without
  // the NoInfer wrapper the compiler would collect a candidate from this prop
  // too and union it in, so a misspelled id would widen the union in silence
  // instead of failing at the line that holds it.
  readonly state: TableState<NoInfer<Id>>;
  readonly onSortChange: (columnId: NoInfer<Id>) => void;
  /**
   * Lets the reader sort by up to three columns, with Shift+click or the sort
   * panel, given a sorts label group too.
   */
  readonly onSortsChange?:
    ((sorts: readonly ColumnSort<NoInfer<Id>>[]) => void) | undefined;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange: (pageSize: number) => void;
  /** Shows the column control, given a columnVisibility label too. */
  readonly onHiddenColumnsChange?:
    ((hiddenColumnIds: readonly NoInfer<Id>[]) => void) | undefined;
  /** Keeps the header row in view as the page scrolls, on wide screens. */
  readonly stickyHeader?: boolean | undefined;
  /** Keeps the first visible column in view while the table scrolls sideways. */
  readonly pinFirstColumn?: boolean | undefined;
  /** Widths to draw the columns at, checked on every change. */
  readonly columnWidths?: ColumnWidths<NoInfer<Id>> | undefined;
  /** Shows the width controls, given a columnWidths label group too. */
  readonly onColumnWidthsChange?:
    ((widths: ColumnWidths<NoInfer<Id>>) => void) | undefined;
  /** Shows the filter controls, given a filters label group too. */
  readonly onFiltersChange?:
    ((filters: readonly ColumnFilter<NoInfer<Id>>[]) => void) | undefined;
  readonly loading: boolean;
  // False until the underlying collection has arrived at least once.
  readonly datasetReady: boolean;
  // The failure as text, so no component tier sees a cause.
  readonly errorMessage: string | null;
  // Optional so the table stays usable without a container behind it.
  readonly onRetry?: (() => void) | undefined;
  /** Called whenever the sorts in state become the order on screen. */
  readonly onSortSettled?:
    | ((
        sortColumnId: NoInfer<Id> | null,
        sortDirection: SortDirection | null,
        thenSortBy?: readonly ColumnSort<NoInfer<Id>>[],
      ) => void)
    | undefined;
  readonly labels: DataTableLabels;
}

/**
 * The failure, in place of the table.
 *
 * a11y: the failure arrives after the initial render, so without a live region
 * a screen reader user is never told the load failed or that a way back is on
 * offer. The role is alert, because the table it replaces is gone.
 */
function ErrorRegion({
  message,
  labels,
  onRetry,
}: {
  readonly message: string;
  readonly labels: DataTableLabels;
  readonly onRetry?: (() => void) | undefined;
}) {
  return (
    <div className={styles.error} role="alert">
      {labels.error(message)}
      {onRetry ? (
        <button type="button" className={styles.retryButton} onClick={onRetry}>
          {labels.retry}
        </button>
      ) : null}
    </div>
  );
}

/** Room for a focus ring, which the host draws outside its control. */
const FOCUS_RING_PX = 4;

/**
 * a11y: scrolls a keyboard-focused control out from under the pinned cell,
 * moving this table's own scroller and nothing else.
 */
function revealFocused({
  currentTarget: table,
  target,
}: FocusEvent<HTMLTableElement>): void {
  // Portals bubble here too, and a pressed text field is :focus-visible.
  if (
    !table.contains(target) ||
    !target.matches(":focus-visible:not(:active)")
  ) {
    return;
  }
  const pinned = [
    ...table.querySelectorAll(`:scope > * > tr > .${styles.pinned}`),
  ];
  if (pinned.some((cell) => cell.contains(target))) return;
  // The header cell, which spans its column; one exists wherever a cell does.
  const pin = pinned[0]!.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  const rtl = getComputedStyle(table).direction === "rtl";
  const overlap = rtl ? box.right - pin.left : pin.right - box.left;
  if (overlap > 0) {
    const shift = overlap + FOCUS_RING_PX;
    // The table sits straight inside its scroller.
    table.parentElement!.scrollLeft += rtl ? shift : -shift;
  }
}

/** The scroller's base class, plus one for each state or option that is on. */
function containerClassName(
  busy: boolean,
  stickyHeader: boolean | undefined,
  pinFirstColumn: boolean | undefined,
  sized: boolean,
): string {
  return [
    styles.tableContainer,
    busy && styles.refreshing,
    stickyHeader && styles.stickyHeader,
    pinFirstColumn && styles.pinning,
    sized && styles.resizable,
  ]
    .filter(Boolean)
    .join(" ");
}

/** The first column still shown. Hiding never empties a table with columns. */
function firstVisibleId<T, Id extends string>(
  columns: readonly Column<T, Id>[],
  hiddenIds: readonly Id[],
): Id | undefined {
  return columns.find((column) => !hiddenIds.includes(column.id))?.id;
}

/** A link can carry a sort nobody pressed, so hasSorted gates the first. */
function sortAnnouncement(
  labels: DataTableLabels,
  sorted: readonly SortedColumn[],
  hasSorted: boolean,
): string {
  if (!hasSorted) return "";
  const [first] = sorted;
  if (!first?.columnLabel) return labels.sortClearedAnnouncement;
  // More than one sort is only in effect with the labels for it.
  if (sorted.length > 1) return labels.sorts!.announcement(sorted);
  // The direction travels as a value, because which word it becomes is a
  // fact about a language.
  return labels.sortedAnnouncement(first.columnLabel, first.direction);
}

/**
 * Silent until settled, because a count mid-request or mid-sort names rows
 * about to go.
 */
function resultsAnnouncement(
  labels: DataTableLabels,
  settled: boolean,
  shown: number,
  total: number,
): string {
  if (!settled) return "";
  if (total === 0) return labels.emptyAnnouncement;
  return labels.results(shown, total);
}

/** Describes the sort for the caption, whose words differ from the region's. */
function sortSummary(
  labels: DataTableLabels,
  sorted: readonly SortedColumn[],
): string {
  const [first] = sorted;
  if (!first) return labels.unsorted;
  if (sorted.length > 1) return labels.sorts!.summary(sorted);
  return labels.sortSummary(first.columnLabel, first.direction);
}

/**
 * Renders a collection as a sortable, paginated table, holding nothing itself.
 * Cells come from the descriptors and words from the labels, so nothing here
 * knows which collection it is showing.
 */
export function DataTable<T, Id extends string>({
  rows,
  columns,
  getRowId,
  state,
  onSortChange,
  onSortsChange,
  onPageChange,
  onPageSizeChange,
  onHiddenColumnsChange,
  stickyHeader,
  pinFirstColumn,
  columnWidths,
  onColumnWidthsChange,
  onFiltersChange,
  loading,
  datasetReady,
  errorMessage,
  onRetry,
  onSortSettled,
  labels,
}: DataTableProps<T, Id>) {
  const filters = useMemo(
    () => activeFilters(columns, state.filters),
    [columns, state.filters],
  );
  // Filtered before the sort, so everything below counts what the sort returns.
  const filteredRows = useMemo(
    () => filterRows(rows, columns, filters),
    [rows, columns, filters],
  );

  const columnIds = useMemo(() => columns.map(({ id }) => id), [columns]);
  const sortLabels = onSortsChange ? labels.sorts : undefined;
  // Without the labels for it, a second sort could not be described, so it is
  // not applied either.
  const sorts = effectiveSorts(columnIds, {
    sortColumnId: state.sortColumnId,
    sortDirection: state.sortDirection,
    thenSortBy: sortLabels ? state.thenSortBy : undefined,
  });
  // Effective ids are all known.
  const sortKeys = sorts.map(({ columnId, direction }) => ({
    column: columns.find((column) => column.id === columnId)!,
    direction,
  }));
  const { sortedRows, sorting } = useSortedRows(
    filteredRows,
    sortKeys,
    getRowId,
  );

  // The clamped page is for reading, never stored.
  const { paginatedData, totalPages, effectivePage } = useMemo(
    () => paginate(sortedRows, state.page, state.pageSize),
    [sortedRows, state.page, state.pageSize],
  );

  // An effect event, so an inline callback is called when the sort settles and
  // not on every render.
  const { sortColumnId, sortDirection, thenSortBy } = state;
  const reportSortSettled = useEffectEvent(() => {
    onSortSettled?.(sortColumnId, sortDirection, thenSortBy);
  });
  // By value, because a caller may build the list again on every render.
  const laterSorts = laterSortsKey(thenSortBy);
  useEffect(() => {
    if (!sorting) reportSortSettled();
  }, [sorting, sortColumnId, sortDirection, laterSorts]);

  // A running sort reads as busy the same way a refetch does.
  const busy = loading || sorting;

  // The announcements name the column labels, not the descriptors' ids.
  const sorted = sortKeys.map(({ column, direction }) => ({
    columnLabel: column.label,
    direction,
  }));

  // A full list comes back as it was, and reporting it would reset the page.
  const toggleSort =
    onSortsChange && sortLabels
      ? (columnId: Id) => {
          const next = toggledSorts(sorts, columnId);
          if (next !== sorts) onSortsChange(next);
        }
      : undefined;

  // Passed beside the full column array, never as a filtered copy, which would
  // lose a sort on a hidden column.
  const hiddenIds = effectiveHiddenIds(columnIds, state.hiddenColumnIds ?? []);
  const pinnedId = pinFirstColumn
    ? firstVisibleId(columns, hiddenIds)
    : undefined;
  const visibleColumns = columns.filter(({ id }) => !hiddenIds.includes(id));
  const widths = useColumnWidths({
    columnIds,
    visibleIds: visibleColumns.map(({ id }) => id),
    columnWidths,
    pinnedId,
    onChange: onColumnWidthsChange,
    labels: labels.columnWidths,
  });
  // Set only for the width panel, so a table without it renders no extra time.
  const [table, setTable] = useState<HTMLTableElement | null>(null);
  const tableRef = widths.panelLabels ? setTable : undefined;

  const captionId = useId();
  const [scrollerRef, scrollsInline] = useInlineOverflow();
  // a11y: a named tab stop only while the table scrolls sideways. The sort
  // buttons inside reach only the header row; the region announces the scroll
  // area and lets arrow keys move the body, with no empty stop elsewhere.
  const scrollRegion = scrollsInline
    ? ({ role: "region", "aria-labelledby": captionId, tabIndex: 0 } as const)
    : undefined;

  // The four views the table can show. The order is the precedence: a failure
  // outranks a pending load, and both outrank a result.
  let body: ReactNode;
  if (errorMessage !== null) {
    body = (
      <ErrorRegion message={errorMessage} labels={labels} onRetry={onRetry} />
    );
  } else if (!datasetReady || (sorting && sortedRows.length === 0)) {
    // Gated on datasetReady. Gating on loading would let the empty-result copy
    // claim a search matched nothing before one was made. A cold sort with
    // nothing settled to show reads as loading rather than as no results.
    body = <div className={styles.loading}>{labels.loading}</div>;
  } else if (paginatedData.length === 0) {
    body = <div className={styles.noResults}>{labels.empty}</div>;
  } else {
    body = (
      <>
        <div
          className={containerClassName(
            busy,
            stickyHeader,
            pinFirstColumn,
            widths.sized,
          )}
          aria-busy={busy}
          ref={scrollerRef}
          {...scrollRegion}
        >
          <table
            ref={tableRef}
            className={styles.table}
            aria-rowcount={sortedRows.length + HEADER_ROW_COUNT}
            onFocus={pinFirstColumn ? revealFocused : undefined}
            // a11y: with columns hidden, the table states its full width.
            aria-colcount={hiddenIds.length > 0 ? columns.length : undefined}
          >
            <caption id={captionId} className={styles.srOnly}>
              {labels.caption(sortedRows.length, sortSummary(labels, sorted))}
            </caption>
            <TableHead
              columns={columns}
              hiddenIds={hiddenIds}
              pinnedId={pinnedId}
              shares={widths.shares}
              sizes={widths.sizes}
              onResize={widths.onResize}
              sorts={sorts}
              onSortChange={onSortChange}
              onSortToggle={toggleSort}
            />
            <TableBody
              rows={paginatedData}
              columns={columns}
              hiddenIds={hiddenIds}
              pinnedId={pinnedId}
              getRowId={getRowId}
              firstRowIndex={
                (effectivePage - 1) * state.pageSize + 1 + HEADER_ROW_COUNT
              }
            />
          </table>
        </div>

        <Pagination
          page={effectivePage}
          totalPages={totalPages}
          pageSize={state.pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          labels={labels.pagination}
        />
      </>
    );
  }

  return (
    <>
      {/* a11y: Live region for announcing sort changes */}
      <div aria-live="polite" aria-atomic="true" className={styles.srOnly}>
        {/* Announced once the new order is on screen. */}
        {sorting ? "" : sortAnnouncement(labels, sorted, state.hasSorted)}
      </div>
      {/* a11y: mounted unconditionally, outside the branch that renders the
          table. A live region created with its message already in it announces
          nothing, which would drop the first row count on a cold start and
          again after a successful retry. The empty result gets a sentence of
          its own for the same reason in reverse, since emptying a region is not
          an announcement either, so a search matching no rows would be
          indistinguishable from a request that never came back. */}
      <div aria-live="polite" aria-atomic="true" className={styles.srOnly}>
        {resultsAnnouncement(
          labels,
          errorMessage === null && !busy && datasetReady,
          paginatedData.length,
          sortedRows.length,
        )}
      </div>

      {/* a11y: outside the view below, so an empty result neither closes the
          control nor drops focus from it. */}
      <ColumnVisibility
        columns={columns}
        hiddenIds={hiddenIds}
        onHiddenColumnsChange={onHiddenColumnsChange}
        datasetReady={datasetReady}
        label={labels.columnVisibility}
      />
      {datasetReady && onSortsChange && sortLabels ? (
        <SortPanel
          columns={columns}
          sorts={sorts}
          onSortsChange={onSortsChange}
          labels={sortLabels}
        />
      ) : null}
      <ColumnFilters
        rows={rows}
        columns={columns}
        filters={filters}
        onFiltersChange={onFiltersChange}
        datasetReady={datasetReady}
        labels={labels.filters}
      />
      <ColumnWidthPanel
        columns={visibleColumns}
        widths={widths}
        pinnedId={pinnedId}
        rows={paginatedData}
        table={table}
        datasetReady={datasetReady}
        labels={widths.panelLabels}
      />

      {body}
    </>
  );
}
