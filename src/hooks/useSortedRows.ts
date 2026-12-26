import { useEffect, useMemo, useState } from "react";

import { sameSorts, type SortKey } from "../components/DataTable/sortRows.js";
import {
  cachedSortedRows,
  sortRowsCached,
  storeSortedRows,
} from "../components/DataTable/sortRowsCached.js";
import { sortRowsSliced } from "../components/DataTable/sortRowsSliced.js";

/**
 * The largest set sorted inside the render. At 4x slowdown, 5,000 rows sort in
 * 41 ms by film genres, the costliest comparator; 6,000 cross the 50 ms line.
 */
export const SYNC_SORT_ROWS = 5_000;

/** An order put on screen and the inputs it was sorted from. */
interface Settled<T, Id extends string> {
  readonly rows: readonly T[] | undefined;
  readonly sorts: readonly SortKey<T, Id>[];
  readonly getRowId: ((row: T) => string) | undefined;
  readonly sorted: readonly T[];
}

/**
 * The sorted rows, and whether a sort is still running. A large cold sort
 * resolves across frames, and the last settled order is shown meanwhile.
 */
export function useSortedRows<T, Id extends string>(
  rows: readonly T[],
  sorts: readonly SortKey<T, Id>[],
  getRowId: (row: T) => string,
): { sortedRows: readonly T[]; sorting: boolean } {
  // The first list with these keys, so an equal new one restarts nothing.
  const [held, setHeld] = useState(sorts);
  const keys = sameSorts(held, sorts) ? held : sorts;
  if (keys !== held) setHeld(keys);

  // The order when it is available inside the render, else null.
  const ready = useMemo(() => {
    if (keys.length === 0) return rows;
    if (rows.length <= SYNC_SORT_ROWS) {
      return sortRowsCached(rows, keys, getRowId);
    }
    return cachedSortedRows(rows, keys, getRowId) ?? null;
  }, [rows, keys, getRowId]);

  // A failed pass is rethrown during render, so the nearest error boundary catches it.
  const [failure, setFailure] = useState<Error | null>(null);

  const [settled, setSettled] = useState<Settled<T, Id>>(() =>
    ready === null
      ? {
          rows: undefined,
          sorts: [],
          getRowId: undefined,
          sorted: [],
        }
      : { rows, sorts: keys, getRowId, sorted: ready },
  );

  const matches =
    settled.rows === rows &&
    sameSorts(settled.sorts, keys) &&
    settled.getRowId === getRowId;
  const current = ready ?? (matches ? settled.sorted : null);

  // Adjusted during render, so the next pending sort shows this order. An empty
  // one is skipped, because showing it during that sort would read as loading.
  if (
    ready !== null &&
    ready.length > 0 &&
    (ready !== settled.sorted || !matches)
  ) {
    setSettled({ rows, sorts: keys, getRowId, sorted: ready });
  }

  useEffect(() => {
    if (ready !== null) return;

    let cancelled = false;
    void sortRowsSliced(rows, keys, getRowId, () => cancelled).then(
      (sorted) => {
        // A pass that never yielded can finish after its cleanup ran.
        if (!sorted || cancelled) return;
        storeSortedRows(rows, keys, getRowId, sorted);
        setSettled({ rows, sorts: keys, getRowId, sorted });
      },
      (error: unknown) => {
        setFailure(new Error("The sort failed.", { cause: error }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [ready, rows, keys, getRowId]);

  if (failure) throw failure;

  return { sortedRows: current ?? settled.sorted, sorting: current === null };
}
