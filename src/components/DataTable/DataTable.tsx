import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { Column } from "./column.js";
import type { ColumnWidths } from "./columnWidths.js";
import { activeFilters, filterRows } from "./filterRows.js";
import {
  effectiveHiddenIds,
  laterSortsKey,
  type ColumnFilter,
  type ColumnSort,
  type TableState,
  type SortDirection,
} from "./tableState.js";
import { TableHead } from "./TableHead.js";
import { TableBody } from "./TableBody.js";
import { TableControls } from "./TableControls.js";
import type { ColumnWidthLabels } from "./ColumnWidthPanel.js";
import type { ColumnFilterValues, FilterLabels } from "./ColumnFilters.js";
import type { SortedColumn, SortLabels } from "./SortPanel.js";
import { Pagination, type PaginationLabels } from "./Pagination.js";
import { tableSorts } from "./tableSorts.js";
import { useColumnWidths } from "./useColumnWidths.js";
import { useInlineOverflow } from "../../hooks/useInlineOverflow.js";
import { useSortedRows } from "../../hooks/useSortedRows.js";
import { paginate } from "../paginate.js";
import { serverView, type ServerMode } from "./serverMode.js";
import styles from "./DataTable.module.scss";

export type {
  ColumnFilterValues,
  ColumnWidthLabels,
  FilterLabels,
  PaginationLabels,
  SortLabels,
};

/**
 * The one header row this table renders. ARIA counts it in aria-rowcount and
 * numbers it as row one, so every body row sits one place after it.
 */
const HEADER_ROW_COUNT = 1;

/** Sorts nothing, so the hook hands a server's rows back as they came. */
const NO_SORT_KEYS: readonly never[] = [];

/** Entries that weave a value take the value, never an assembled word. */
export interface DataTableLabels {
  /**
   * Shown in place of the whole view until the rows have arrived once, and while
   * a server's empty answer is being replaced.
   */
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
  /** The whole collection, or with `server` set, the one page to show. */
  readonly rows: readonly T[];
  /**
   * Makes `rows` one page that a server searched, filtered, sorted and cut, and
   * it is shown as given.
   */
  readonly server?: ServerMode | undefined;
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
  /** A search box to show in one row with the menus, before them. */
  readonly search?: ReactNode;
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
  /**
   * Value lists for a table that does not hold every row. With `server` set, a
   * value-filtered column without an entry gets no section.
   */
  readonly filterValues?:
    readonly ColumnFilterValues<NoInfer<Id>>[] | undefined;
  readonly loading: boolean;
  // False until the underlying collection has arrived at least once.
  readonly datasetReady: boolean;
  // The failure as text, so no component tier sees a cause.
  readonly errorMessage: string | null;
  // Optional so the table stays usable without a container behind it.
  readonly onRetry?: (() => void) | undefined;
  /**
   * Called whenever the sorts in state become the order on screen. With `server`
   * set, that is when loading ends without an error, or they change while idle.
   */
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
  heldFocus,
}: {
  readonly message: string;
  readonly labels: DataTableLabels;
  readonly onRetry?: (() => void) | undefined;
  /** Set when the view this replaces held focus. */
  readonly heldFocus: RefObject<boolean>;
}) {
  // The button that takes over that focus.
  const retryRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    // a11y: drawn even after a mouse press, since the focus moved on its own.
    if (heldFocus.current) retryRef.current?.focus({ focusVisible: true });
  }, [heldFocus]);

  return (
    <div className={styles.error} role="alert">
      {labels.error(message)}
      {onRetry ? (
        <button
          ref={retryRef}
          type="button"
          className={styles.retryButton}
          onClick={onRetry}
        >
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
  // The table sits straight inside its scroller.
  const scroller = table.parentElement!;
  if (overlap > 0) {
    const shift = overlap + FOCUS_RING_PX;
    scroller.scrollLeft += rtl ? shift : -shift;
  }
  // WebKit scrolls to the control only after this event, and lands clear of
  // the pinned cell when told how much of the edge it covers. Undone before
  // focus moves on, or entering the pinned column would scroll the table.
  scroller.style.scrollPaddingInlineStart = `${pin.width + FOCUS_RING_PX}px`;
  const undone = new AbortController();
  const undo = () => {
    scroller.style.scrollPaddingInlineStart = "";
    undone.abort();
  };
  const { signal } = undone;
  target.addEventListener("blur", undo, { signal });
  // A control removed while focused may never blur, but Tab is still a key press.
  document.addEventListener("keydown", undo, { capture: true, signal });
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

/** The rows to render and the numbers describing them, from a server or sliced here. */
function pageView<T>(
  server: ServerMode | undefined,
  rows: readonly T[],
  page: number,
  pageSize: number,
  asking: boolean,
) {
  if (server) {
    const view = serverView(server, { page, pageSize }, asking);
    // Decided by the total, since a page past the end can be empty on its own.
    return { ...view, rows, empty: view.total === 0 };
  }
  const slice = paginate(rows, page, pageSize);
  return {
    rows: slice.paginatedData,
    total: rows.length,
    firstRow: (slice.effectivePage - 1) * pageSize + 1,
    page: slice.effectivePage,
    totalPages: slice.totalPages,
    empty: slice.paginatedData.length === 0,
  };
}

/**
 * The text last seen while not held, returned while held. An undefined hold
 * returns the text as it is and stores nothing.
 */
function useHeldText(text: string, hold: boolean | undefined): string {
  const [held, setHeld] = useState("");
  if (hold === false && text !== held) setHeld(text);
  return hold ? held : text;
}

/**
 * Whether to show the loading label. Not decided by loading alone, or a refetch
 * would replace the table; work over an empty result has nothing else to show.
 */
function nothingYet(
  datasetReady: boolean,
  working: boolean,
  total: number,
): boolean {
  return !datasetReady || (working && total === 0);
}

/** What the two live regions could say, and what decides whether they may. */
interface Announcements {
  readonly sort: string;
  readonly results: string;
  readonly served: boolean;
  readonly sorting: boolean;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly empty: boolean;
}

/**
 * a11y: a server's page holds both announcements until it arrives, so an
 * unchanged one is not spoken again. A sort that failed stays unannounced.
 */
function useAnnouncements({
  sort,
  results,
  served,
  sorting,
  loading,
  failed,
  empty,
}: Announcements) {
  const sortText = useHeldText(
    sorting ? "" : sort,
    served ? loading || failed : undefined,
  );
  const resultsText = useHeldText(
    results,
    // Not over an empty answer, so a second one in a row is still spoken.
    served ? loading && !failed && !empty : undefined,
  );
  return { sortText, resultsText };
}

/**
 * Renders a collection as a sortable, paginated table, holding nothing itself.
 * Cells come from the descriptors and words from the labels, so nothing here
 * knows which collection it is showing.
 */
export function DataTable<T, Id extends string>({
  rows,
  server,
  columns,
  getRowId,
  state,
  onSortChange,
  onSortsChange,
  onPageChange,
  onPageSizeChange,
  onHiddenColumnsChange,
  search,
  stickyHeader,
  pinFirstColumn,
  columnWidths,
  onColumnWidthsChange,
  onFiltersChange,
  filterValues,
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
  const served = server !== undefined;
  // Filtered before the sort, so everything below counts what the sort returns.
  const filteredRows = useMemo(
    () => (served ? rows : filterRows(rows, columns, filters)),
    [served, rows, columns, filters],
  );

  const columnIds = useMemo(() => columns.map(({ id }) => id), [columns]);
  const { sorts, keys, sorted, several } = tableSorts(
    columns,
    state,
    onSortsChange,
    labels.sorts,
  );
  const { sortedRows, sorting } = useSortedRows(
    filteredRows,
    served ? NO_SORT_KEYS : keys,
    getRowId,
  );

  // The clamped page is for reading, never stored.
  const asking = served && loading;
  const view = useMemo(
    () => pageView(server, sortedRows, state.page, state.pageSize, asking),
    [server, sortedRows, state.page, state.pageSize, asking],
  );

  // An effect event, so an inline callback is called when the sort settles and
  // not on every render.
  const { sortColumnId, sortDirection, thenSortBy } = state;
  const reportSortSettled = useEffectEvent(() => {
    onSortSettled?.(sortColumnId, sortDirection, thenSortBy);
  });
  // By value, because a caller may build the list again on every render.
  const laterSorts = laterSortsKey(thenSortBy);
  // A server's rows have to arrive, without an error, before their sort shows.
  const arrived = datasetReady && !loading && errorMessage === null;
  const settled = served ? arrived : !sorting;
  useEffect(() => {
    if (settled) reportSortSettled();
  }, [settled, sortColumnId, sortDirection, laterSorts]);

  // A running sort reads as busy the same way a refetch does.
  const busy = loading || sorting;

  // Passed beside the full column array, never as a filtered copy, which would
  // lose a sort on a hidden column.
  const hiddenIds = effectiveHiddenIds(columnIds, state.hiddenColumnIds ?? []);
  const pinnedId = pinFirstColumn
    ? firstVisibleId(columns, hiddenIds)
    : undefined;
  const onTableFocus = pinFirstColumn ? revealFocused : undefined;
  // a11y: with columns hidden, the table states its full width.
  const fullWidth = hiddenIds.length > 0 ? columns.length : undefined;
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
  // a11y: a server's page can fail on any press, taking the pressed control with
  // it, so focus held here goes to Retry and not to the body.
  const heldFocus = useRef(false);
  // The scroller's ref, whose cleanup runs while the view is still attached.
  const viewRef = useCallback(
    (scroller: HTMLDivElement) => {
      scrollerRef(scroller);
      // The pager is the scroller's next sibling.
      return () => {
        heldFocus.current =
          served &&
          [scroller, scroller.nextElementSibling!].some((part) =>
            part.contains(document.activeElement),
          );
        scrollerRef(null);
      };
    },
    [served, scrollerRef],
  );
  // Kept for one commit, so a later failure cannot act on it.
  useLayoutEffect(() => {
    heldFocus.current = false;
  });
  // a11y: a named tab stop only while the table scrolls sideways. The sort
  // buttons inside reach only the header row; the region announces the scroll
  // area and lets arrow keys move the body, with no empty stop elsewhere.
  const scrollRegion = scrollsInline
    ? ({ role: "region", "aria-labelledby": captionId, tabIndex: 0 } as const)
    : undefined;

  const { sortText, resultsText } = useAnnouncements({
    sort: sortAnnouncement(labels, sorted, state.hasSorted),
    results: resultsAnnouncement(
      labels,
      arrived && !sorting,
      view.rows.length,
      view.total,
    ),
    served,
    sorting,
    loading,
    failed: errorMessage !== null,
    empty: view.empty,
  });

  // The four views the table can show. The order is the precedence: a failure
  // outranks a pending load, and both outrank a result.
  let body: ReactNode;
  if (errorMessage !== null) {
    body = (
      <ErrorRegion
        message={errorMessage}
        labels={labels}
        onRetry={onRetry}
        heldFocus={heldFocus}
      />
    );
  } else if (nothingYet(datasetReady, sorting || asking, view.total)) {
    body = <div className={styles.loading}>{labels.loading}</div>;
  } else if (view.empty) {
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
          ref={viewRef}
          {...scrollRegion}
        >
          <table
            ref={tableRef}
            className={styles.table}
            aria-rowcount={view.total + HEADER_ROW_COUNT}
            onFocus={onTableFocus}
            aria-colcount={fullWidth}
          >
            <caption id={captionId} className={styles.srOnly}>
              {labels.caption(view.total, sortSummary(labels, sorted))}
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
              onSortToggle={several?.toggle}
            />
            <TableBody
              rows={view.rows}
              columns={columns}
              hiddenIds={hiddenIds}
              pinnedId={pinnedId}
              getRowId={getRowId}
              firstRowIndex={view.firstRow + HEADER_ROW_COUNT}
            />
          </table>
        </div>

        <Pagination
          page={view.page}
          totalPages={view.totalPages}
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
        {sortText}
      </div>
      {/* a11y: mounted unconditionally, outside the branch that renders the
          table. A live region created with its message already in it announces
          nothing, which would drop the first row count on a cold start and
          again after a successful retry. The empty result gets a sentence of
          its own for the same reason in reverse, since emptying a region is not
          an announcement either, so a search matching no rows would be
          indistinguishable from a request that never came back. */}
      <div aria-live="polite" aria-atomic="true" className={styles.srOnly}>
        {resultsText}
      </div>

      {/* a11y: outside the view below, so an empty result neither closes a
          menu nor drops focus from it. */}
      <TableControls
        search={search}
        ready={datasetReady}
        rows={served ? undefined : rows}
        filterValues={filterValues}
        columns={columns}
        filters={filters}
        onFiltersChange={onFiltersChange}
        filterLabels={labels.filters}
        sorts={sorts}
        several={several}
        hiddenIds={hiddenIds}
        onHiddenColumnsChange={onHiddenColumnsChange}
        visibilityLabel={labels.columnVisibility}
        visibleColumns={visibleColumns}
        widths={widths}
        widthLabels={widths.panelLabels}
        pinnedId={pinnedId}
        pageRows={view.rows}
        table={table}
      />

      {body}
    </>
  );
}
