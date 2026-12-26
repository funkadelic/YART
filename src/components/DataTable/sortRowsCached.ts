import { sameSorts, sortRows, type SortKey } from "./sortRows.js";

/** One stored sort: its input, its keys, the order produced, and row identity. */
interface Entry {
  readonly input: readonly unknown[];
  readonly sorts: readonly SortKey<unknown, string>[];
  readonly sorted: readonly unknown[];
  readonly getRowId: unknown;
}

/**
 * The last sort per first column object and direction, so a new later key
 * replaces the order. Weak, so a rebuilt column array releases its entries.
 *
 * ponytail: two arrays retained per first column and direction sorted, the
 * input and its order; bound the entries if that memory matters.
 */
const CACHE = new WeakMap<object, { asc?: Entry; desc?: Entry }>();

/**
 * Same result as `sortRows`, reusing the last order for those keys when it
 * covers the rows. Keyed on the column objects, which the container rebuilds on
 * a locale change, so no locale serves another's order.
 */
export function sortRowsCached<T, Id extends string>(
  rows: readonly T[],
  sorts: readonly SortKey<T, Id>[],
  getRowId: (row: T) => string,
): readonly T[] {
  if (sorts.length === 0) return rows;

  const hit = cachedSortedRows(rows, sorts, getRowId);
  if (hit) return hit;

  const sorted = sortRows(rows, sorts, getRowId);
  storeSortedRows(rows, sorts, getRowId, sorted);
  return sorted;
}

/**
 * The stored order for these rows, or undefined when none covers them. Takes at
 * least one key.
 */
export function cachedSortedRows<T, Id extends string>(
  rows: readonly T[],
  sorts: readonly SortKey<T, Id>[],
  getRowId: (row: T) => string,
): readonly T[] | undefined {
  const { column, direction } = sorts[0]!;
  const entry = CACHE.get(column)?.[direction];
  if (
    entry?.getRowId !== getRowId ||
    !sameSorts(entry.sorts as readonly SortKey<T, Id>[], sorts)
  ) {
    return undefined;
  }

  if (rows === entry.input) return entry.sorted as readonly T[];

  // A strict total order restricted to a subset is that subset's sort.
  // Delete, not has: each row is taken at most once, so repeats cannot match.
  const remaining = new Set<unknown>(rows);
  const restricted = entry.sorted.filter((row) => remaining.delete(row));
  if (restricted.length === rows.length) return restricted as readonly T[];
  return undefined;
}

/** Records the order a sort of these rows produced, replacing the last one. */
export function storeSortedRows<T, Id extends string>(
  rows: readonly T[],
  sorts: readonly SortKey<T, Id>[],
  getRowId: (row: T) => string,
  sorted: readonly T[],
): void {
  const { column, direction } = sorts[0]!;
  let record = CACHE.get(column);
  if (!record) {
    record = {};
    CACHE.set(column, record);
  }
  record[direction] = {
    input: rows,
    sorts: sorts as readonly SortKey<unknown, string>[],
    sorted,
    getRowId,
  };
}
