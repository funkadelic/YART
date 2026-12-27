import type { Column } from "./column.js";
import type { SortedColumn, SortLabels } from "./SortPanel.js";
import type { SortKey } from "./sortRows.js";
import {
  effectiveSorts,
  toggledSorts,
  type ColumnSort,
  type TableState,
} from "./tableState.js";

/** Several sorts, for a table that can show and change them. */
export interface SeveralSorts<Id extends string> {
  readonly labels: SortLabels;
  readonly change: (sorts: readonly ColumnSort<Id>[]) => void;
  /** Takes a Shift+click. */
  readonly toggle: (columnId: Id) => void;
}

/** The sorts in effect, in each form the table needs them. */
interface TableSorts<T, Id extends string> {
  readonly sorts: readonly ColumnSort<Id>[];
  readonly keys: readonly SortKey<T, Id>[];
  /** By column label, for the sentences. */
  readonly sorted: readonly SortedColumn[];
  readonly several: SeveralSorts<Id> | undefined;
}

/**
 * The sorts a table applies. Only the first one without both the handler and the
 * labels, since such a table could not describe a second.
 */
export function tableSorts<T, Id extends string>(
  columns: readonly Column<T, Id>[],
  state: TableState<Id>,
  change: SeveralSorts<Id>["change"] | undefined,
  labels: SortLabels | undefined,
): TableSorts<T, Id> {
  const offered = change && labels ? { labels, change } : undefined;
  const sorts = effectiveSorts(
    columns.map(({ id }) => id),
    { ...state, thenSortBy: offered && state.thenSortBy },
  );
  const keys = sorts.map(({ columnId, direction }) => ({
    // Effective ids are all known.
    column: columns.find((column) => column.id === columnId)!,
    direction,
  }));

  return {
    sorts,
    keys,
    sorted: keys.map(({ column, direction }) => ({
      columnLabel: column.label,
      direction,
    })),
    several: offered && {
      ...offered,
      toggle: (columnId) => {
        const next = toggledSorts(sorts, columnId);
        // A full list comes back as it was, and reporting it would reset the page.
        if (next !== sorts) offered.change(next);
      },
    },
  };
}
