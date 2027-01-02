import { useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  DEFAULT_TABLE_STATE,
  applyTableAction,
  parseTableState,
  serializeTableState,
  useDebouncedCallback,
  type Column,
  type ColumnFilter,
  type ColumnSort,
  type ColumnWidths,
  type SortDirection,
  type TableState,
} from "yet-another-react-table";

import {
  MAX_SORTS,
  effectiveSorts,
  laterSortsKey,
} from "../components/DataTable/tableState";
import type { PageId } from "../i18n/catalogs/en";
import {
  readColumnWidths,
  saveColumnWidths,
  subscribeColumnWidths,
} from "./DatasetPage/columnWidthStore";
import { RecoveryContext } from "./RootLayout/recoveryContext";

/** How long typing has to pause before the term is committed. */
const SEARCH_DEBOUNCE_MS = 150;

/** What one page's view is read with. */
export interface TableViewOptions<T, Id extends string> {
  readonly page: PageId;
  readonly columnIds: readonly Id[];
  readonly columns: readonly Column<T, Id>[];
  /** Holds the address back until a requested sort is on screen. */
  readonly waitsForSort: boolean;
}

/** The view the address names, over the defaults. */
function readView<T, Id extends string>(
  columnIds: readonly Id[],
  columns: readonly Column<T, Id>[],
): TableState<Id> {
  return {
    ...DEFAULT_TABLE_STATE,
    ...parseTableState(window.location.search, columnIds, columns),
  };
}

/**
 * The view to retry with. The first retry keeps every sort, the next ones leave
 * out one each, then three sorts are tried alone, and after those none is left.
 */
function viewForAttempt<Id extends string>(
  view: TableState<Id>,
  columnIds: readonly Id[],
  attempt: number,
): TableState<Id> {
  if (attempt === 0) return view;
  const sorts = effectiveSorts(columnIds, view);
  const { length } = sorts;
  let left: readonly ColumnSort<Id>[] = [];
  if (attempt <= length) left = sorts.toSpliced(-attempt, 1);
  // With fewer than three, leaving one out has already tried each alone.
  else if (length === MAX_SORTS)
    left = sorts.slice(attempt - length - 1, attempt - length);
  const [first, ...later] = left;
  return {
    ...view,
    sortColumnId: first?.columnId ?? null,
    sortDirection: first?.direction ?? null,
    thenSortBy: later,
  };
}

/** The view state the page types share: address, handlers, search box and widths. */
export function useTableView<T, Id extends string>({
  page,
  columnIds,
  columns,
  waitsForSort,
}: TableViewOptions<T, Id>) {
  const { attempt, endRecovery } = useContext(RecoveryContext);

  // Read here first, so the first render is already the restored view.
  const [linked] = useState(() => readView(columnIds, columns));
  const [state, setState] = useState(() =>
    waitsForSort ? viewForAttempt(linked, columnIds, attempt) : linked,
  );

  // Beside the view state, not in it, so no width reaches the address.
  const [columnWidths, setColumnWidths] = useState(() =>
    readColumnWidths(page, columnIds),
  );

  // A drag in progress goes on over the new widths, and its release wins.
  useEffect(
    () =>
      subscribeColumnWidths(page, () => {
        setColumnWidths(readColumnWidths(page, columnIds));
      }),
    [page, columnIds],
  );

  // The sorts last on screen, so a sort that fails across frames stays out of
  // the address. They start as the linked ones, so a retry with fewer is written
  // only once it has worked.
  const [settledSort, setSettledSort] = useState(() => ({
    sortColumnId: linked.sortColumnId,
    sortDirection: linked.sortDirection,
    thenSortBy: linked.thenSortBy,
  }));
  const sortPending =
    waitsForSort &&
    (state.sortColumnId !== settledSort.sortColumnId ||
      state.sortDirection !== settledSort.sortDirection ||
      laterSortsKey(state.thenSortBy) !==
        laterSortsKey(settledSort.thenSortBy));

  /** Takes the table's report of the sorts now on screen. */
  const handleSortSettled = useCallback(
    (
      sortColumnId: Id | null,
      sortDirection: SortDirection | null,
      thenSortBy?: readonly ColumnSort<Id>[],
    ) => {
      endRecovery();
      setSettledSort((settled) =>
        settled.sortColumnId === sortColumnId &&
        settled.sortDirection === sortDirection &&
        laterSortsKey(settled.thenSortBy) === laterSortsKey(thenSortBy)
          ? settled
          : { sortColumnId, sortDirection, thenSortBy },
      );
    },
    [endRecovery],
  );

  // What is in the box, which is not yet what the table was asked for.
  const [searchInput, setSearchInput] = useState(state.query);

  // One address is one view per resolved locale, which stays out of it so a
  // link never forces the sender's language on whoever opens it.
  useEffect(() => {
    // The only address write the site makes: replaceState, never a push.
    if (sortPending) return;
    const next = serializeTableState(state, window.location.search, columns);
    if (next === window.location.search) return;

    // An empty query is written as the path, since "" keeps the stale query.
    // Guarded: a browser that rate limits history writes throws.
    try {
      window.history.replaceState(
        window.history.state,
        "",
        next === ""
          ? window.location.pathname + window.location.hash
          : next + window.location.hash,
      );
    } catch {
      // The view state is unchanged and correct; only the address fell behind.
    }
  }, [state, sortPending, columns]);

  // The functional updater form keeps these dependency arrays empty.
  /** Cycles one column's sort. */
  const handleSort = useCallback(
    (columnId: Id) => {
      endRecovery();
      setState((view) => applyTableAction(view, { type: "sort", columnId }));
    },
    [endRecovery],
  );

  /** Takes the whole list of sorts. */
  const handleSortsChange = useCallback(
    (sorts: readonly ColumnSort<Id>[]) => {
      endRecovery();
      setState((view) => applyTableAction(view, { type: "sorts", sorts }));
    },
    [endRecovery],
  );

  /** Goes to another page. */
  const handlePageChange = useCallback((next: number) => {
    setState((view) => applyTableAction(view, { type: "page", page: next }));
  }, []);

  /** Changes how many rows a page holds. */
  const handlePageSizeChange = useCallback((pageSize: number) => {
    setState((view) => applyTableAction(view, { type: "pageSize", pageSize }));
  }, []);

  /** Hides and shows columns. */
  const handleHiddenColumnsChange = useCallback(
    (hiddenColumnIds: readonly Id[]) => {
      setState((view) =>
        applyTableAction(view, { type: "hiddenColumns", hiddenColumnIds }),
      );
    },
    [],
  );

  /** Takes the whole list of filters. */
  const handleFiltersChange = useCallback(
    (filters: readonly ColumnFilter<Id>[]) => {
      setState((view) => applyTableAction(view, { type: "filters", filters }));
    },
    [],
  );

  /** Keeps and saves the widths; `page` never changes for a mounted view. */
  const handleColumnWidthsChange = useCallback(
    (widths: ColumnWidths<Id>) => {
      setColumnWidths(widths);
      saveColumnWidths(page, widths);
    },
    [page],
  );

  /** Where a pause in typing lands, trimmed as the address parse trims. */
  const commitSearch = useCallback((term: string) => {
    const query = term.trim();
    setState((view) => applyTableAction(view, { type: "query", query }));
  }, []);

  const { schedule: scheduleSearchCommit, cancel: cancelSearchCommit } =
    useDebouncedCallback(commitSearch, SEARCH_DEBOUNCE_MS);

  // Declared after the scheduler, whose pending commit a traversal cancels.
  useEffect(() => {
    /** Restores the whole view from the address in one write. */
    const handlePopState = () => {
      // Keystrokes belong to the view being left.
      cancelSearchCommit();
      const restored = readView(columnIds, columns);
      // `hasSorted` is carried over, because the address does not hold it.
      setState((view) => ({ ...restored, hasSorted: view.hasSorted }));
      setSearchInput(restored.query);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [columnIds, columns, cancelSearchCommit]);

  const searchInputRef = useRef<HTMLInputElement>(null);

  /** a11y: somewhere for focus to go before a Retry button goes away. */
  const focusSearch = useCallback(() => {
    searchInputRef.current?.focus();
  }, []);

  /** The box repaints on each keystroke while the commit waits for a pause. */
  const handleSearchChange = useCallback(
    (term: string) => {
      setSearchInput(term);
      scheduleSearchCommit(term);
    },
    [scheduleSearchCommit],
  );

  return {
    state,
    tableProps: {
      state,
      onSortChange: handleSort,
      onSortsChange: handleSortsChange,
      onPageChange: handlePageChange,
      onPageSizeChange: handlePageSizeChange,
      onHiddenColumnsChange: handleHiddenColumnsChange,
      columnWidths,
      onColumnWidthsChange: handleColumnWidthsChange,
      onFiltersChange: handleFiltersChange,
      onSortSettled: handleSortSettled,
    },
    searchBox: {
      value: searchInput,
      onChange: handleSearchChange,
      ref: searchInputRef,
    },
    focusSearch,
  };
}
