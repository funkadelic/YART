/** Which way a sorted column runs. */
export type SortDirection = "asc" | "desc";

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
    case "sort": {
      const { columnId } = action;
      // Sorting cycles through ascending, descending, unsorted, then over.
      // Every branch reports a sort, the one that clears included.
      if (state.sortColumnId !== columnId) {
        return {
          sortColumnId: columnId,
          sortDirection: "asc",
          hasSorted: true,
        };
      }
      if (state.sortDirection === "asc") {
        return { sortDirection: "desc", hasSorted: true };
      }
      if (state.sortDirection === "desc") {
        return { sortColumnId: null, sortDirection: null, hasSorted: true };
      }
      return { sortColumnId: columnId, sortDirection: "asc", hasSorted: true };
    }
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

  // Sort, size, search and filters replace rows, so those four return to page 1.
  // Hidden columns already returned above; a seventh action has to decide.
  return { ...state, ...changedBy(state, action), page: 1 };
}
