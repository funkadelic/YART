import type { Column } from "./column.js";
import type { SortDirection } from "./tableState.js";

/** One key of a sort: a column and which way it runs. */
export interface SortKey<T, Id extends string> {
  readonly column: Column<T, Id>;
  readonly direction: SortDirection;
}

/** Whether two key lists name the same columns and directions, in order. */
export function sameSorts<T, Id extends string>(
  a: readonly SortKey<T, Id>[],
  b: readonly SortKey<T, Id>[],
): boolean {
  return (
    a.length === b.length &&
    a.every(
      ({ column, direction }, at) =>
        column === b[at]?.column && direction === b[at].direction,
    )
  );
}

/** Row identity is a table-level prop, so the tiebreak lives here. */
export function sortRows<T, Id extends string>(
  rows: readonly T[],
  sorts: readonly SortKey<T, Id>[],
  getRowId: (row: T) => string,
): readonly T[] {
  if (sorts.length === 0) return rows;

  // The resolved collection is module-cached and shared, so it is treated as
  // immutable and the sort runs over a copy.
  return rows.toSorted(rowComparator(sorts, getRowId));
}

/** Each key's comparison in turn, then the identity tiebreak: a strict total order. */
export function rowComparator<T, Id extends string>(
  sorts: readonly SortKey<T, Id>[],
  getRowId: (row: T) => string,
): (a: T, b: T) => number {
  // Chained from the last key, because a loop in here slows every single sort.
  return sorts.reduceRight<(a: T, b: T) => number>(
    (next, { column, direction }) =>
      (a, b) =>
        column.compare(a, b, direction) || next(a, b),
    (a, b) => compareIdentities(getRowId(a), getRowId(b)),
  );
}

/** An identity is not a visible value, so it is never flipped or collated. */
function compareIdentities(aId: string, bId: string): number {
  if (aId === bId) return 0;
  return aId < bId ? -1 : 1;
}
