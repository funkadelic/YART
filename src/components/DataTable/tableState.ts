/** Which way a sorted column runs. */
export type SortDirection = "asc" | "desc";

/** A column and which way it sorts. */
export interface ColumnSort<Id extends string> {
  readonly columnId: Id;
  readonly direction: SortDirection;
}

/** The most columns a table sorts by at once. */
export const MAX_SORTS = 3;

/** A filter on one column: any of the listed values, or a number within bounds. */
export type ColumnFilter<Id extends string> =
  | {
      readonly columnId: Id;
      readonly type: "values";
      readonly values: readonly string[];
    }
  | {
      readonly columnId: Id;
      readonly type: "range";
      readonly min?: number | undefined;
      readonly max?: number | undefined;
    };

/** Everything the table remembers. Five separate writes would be five tears. */
export interface TableState<Id extends string> {
  readonly sortColumnId: Id | null;
  readonly sortDirection: SortDirection | null;
  /** The sorts that break the first one's ties; absent means none. */
  readonly thenSortBy?: readonly ColumnSort<Id>[] | undefined;
  readonly page: number;
  readonly pageSize: number;
  readonly query: string;
  /** A cleared sort and a sort never applied otherwise look the same. */
  readonly hasSorted: boolean;
  /** Columns the reader has hidden; absent means none. */
  readonly hiddenColumnIds?: readonly Id[] | undefined;
  /** The filters the reader has set; absent means none. */
  readonly filters?: readonly ColumnFilter<Id>[] | undefined;
}

export type TableAction<Id extends string> =
  | { readonly type: "sort"; readonly columnId: Id }
  | { readonly type: "sorts"; readonly sorts: readonly ColumnSort<Id>[] }
  | { readonly type: "page"; readonly page: number }
  | { readonly type: "pageSize"; readonly pageSize: number }
  | { readonly type: "query"; readonly query: string }
  | {
      readonly type: "hiddenColumns";
      readonly hiddenColumnIds: readonly Id[];
    }
  | {
      readonly type: "filters";
      readonly filters: readonly ColumnFilter<Id>[];
    };

/** Where a table starts. Typed over no id, so it fits any id union. */
export const DEFAULT_TABLE_STATE: TableState<never> = {
  sortColumnId: null,
  sortDirection: null,
  page: 1,
  pageSize: 10,
  query: "",
  hasSorted: false,
};

/** The page sizes offered, and the rule validating a size from outside. */
export const PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50, 100];

/**
 * The ids actually hidden: known ones, once each, in column order, and none
 * when the request would leave no column on screen.
 */
export function effectiveHiddenIds<Id extends string>(
  columnIds: readonly Id[],
  requested: readonly string[],
): readonly Id[] {
  const hidden = columnIds.filter((id) => requested.includes(id));
  return hidden.length < columnIds.length ? hidden : [];
}

/**
 * The sorts in effect: known columns, once each, at most MAX_SORTS. None
 * without a first sort, whatever thenSortBy holds.
 */
export function effectiveSorts<Id extends string>(
  columnIds: readonly Id[],
  {
    sortColumnId,
    sortDirection,
    thenSortBy = [],
  }: Pick<TableState<Id>, "sortColumnId" | "sortDirection" | "thenSortBy">,
): readonly ColumnSort<Id>[] {
  if (sortColumnId === null || sortDirection === null) return [];

  // Delete, not has: each column is taken at most once.
  const unused = new Set(columnIds);
  return [{ columnId: sortColumnId, direction: sortDirection }, ...thenSortBy]
    .filter(({ columnId }) => unused.delete(columnId))
    .slice(0, MAX_SORTS);
}

/** The later sorts as one string, so a rebuilt but equal list compares equal. */
export function laterSortsKey(thenSortBy: readonly ColumnSort<string>[] = []) {
  return JSON.stringify(
    thenSortBy.map(({ columnId, direction }) => [columnId, direction]),
  );
}

/**
 * The list after Shift+click on a column: added ascending, then descending,
 * then removed. A full list is returned as it is.
 */
export function toggledSorts<Id extends string>(
  sorts: readonly ColumnSort<Id>[],
  columnId: Id,
): readonly ColumnSort<Id>[] {
  const at = sorts.findIndex((sort) => sort.columnId === columnId);
  if (at === -1) {
    return sorts.length < MAX_SORTS
      ? [...sorts, { columnId, direction: "asc" }]
      : sorts;
  }
  return sorts[at]?.direction === "asc"
    ? sorts.with(at, { columnId, direction: "desc" })
    : sorts.toSpliced(at, 1);
}

/** The fields a sort press changes. It leaves one sort or none. */
function pressedSort<Id extends string>(
  state: TableState<Id>,
  columnId: Id,
): Partial<TableState<Id>> {
  // Sorting cycles through ascending, descending, unsorted, then over.
  if (state.sortColumnId === columnId) {
    if (state.sortDirection === "asc") return { sortDirection: "desc" };
    if (state.sortDirection === "desc") {
      return { sortColumnId: null, sortDirection: null };
    }
  }
  return { sortColumnId: columnId, sortDirection: "asc" };
}

/** The state with no thenSortBy key, as one sort leaves it. */
function withoutLaterSorts<Id extends string>(
  state: TableState<Id>,
): TableState<Id> {
  if (!("thenSortBy" in state)) return state;
  const kept = { ...state };
  delete kept.thenSortBy;
  return kept;
}

/** The fields a whole new list of sorts changes. */
function listedSorts<Id extends string>(
  sorts: readonly ColumnSort<Id>[],
): Partial<TableState<Id>> {
  const [first, ...rest] = sorts;
  return {
    sortColumnId: first?.columnId ?? null,
    sortDirection: first?.direction ?? null,
    ...(rest.length > 0 && { thenSortBy: rest }),
  };
}

/** The fields an action changes, before the shared page reset lands on top. */
function changedBy<Id extends string>(
  state: TableState<Id>,
  action: Exclude<TableAction<Id>, { type: "page" | "hiddenColumns" }>,
): Partial<TableState<Id>> {
  switch (action.type) {
    case "filters":
      return { filters: action.filters };
    case "pageSize":
      return { pageSize: action.pageSize };
    case "query":
      return { query: action.query };
    // Every sort action reports a sort, the one that clears included.
    case "sort":
      return {
        ...pressedSort(state, action.columnId),
        hasSorted: true,
      };
    case "sorts":
      return { ...listedSorts(action.sorts), hasSorted: true };
  }
}

/** The only thing that moves the table from one state to the next. */
export function applyTableAction<Id extends string>(
  state: TableState<Id>,
  action: TableAction<Id>,
): TableState<Id> {
  if (action.type === "page") {
    // Taken exactly as given. Correcting here would store a position the reader
    // did not choose, and a position arriving before its rows would be
    // corrected against no rows at all. The clamp belongs to the read.
    return { ...state, page: action.page };
  }

  // Hiding a column changes no rows, so the page is kept.
  if (action.type === "hiddenColumns") {
    return { ...state, hiddenColumnIds: action.hiddenColumnIds };
  }

  // The one action a control can emit at its current value, because the
  // debounce commits any pause, including a sequence that undoes itself. The
  // identical object comes back, so there is no render and no address write.
  if (action.type === "query" && action.query === state.query) {
    return state;
  }

  // Sort, sorts, size, search and filters replace rows, so those return to page
  // 1. Hidden columns already returned above; an eighth action has to decide.
  const resorts = action.type === "sort" || action.type === "sorts";
  const kept = resorts ? withoutLaterSorts(state) : state;
  return { ...kept, ...changedBy(state, action), page: 1 };
}
