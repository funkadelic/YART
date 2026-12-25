import type { Column } from "./column.js";
import type { ColumnFilter } from "./tableState.js";

/** What the filter rule needs to know about a column. */
export interface FilterableColumn<Id extends string> {
  readonly id: Id;
  readonly filter?: { readonly type: "values" | "range" } | undefined;
}

/** A bound that can be compared and written to an address. */
function finiteBound(bound: number | undefined): number | undefined {
  return Number.isFinite(bound) ? bound : undefined;
}

/**
 * The filters that apply: at most one per column, in column order, of the kind
 * the column declares, and holding a value or a bound.
 */
export function activeFilters<Id extends string>(
  columns: readonly FilterableColumn<Id>[],
  filters: readonly ColumnFilter<string>[] = [],
): readonly ColumnFilter<Id>[] {
  return columns.flatMap<ColumnFilter<Id>>(({ id, filter: declared }) => {
    const filter = filters.find(({ columnId }) => columnId === id);
    if (!filter || filter.type !== declared?.type) return [];

    if (filter.type === "values") {
      return filter.values.length > 0 ? [{ ...filter, columnId: id }] : [];
    }

    const min = finiteBound(filter.min);
    const max = finiteBound(filter.max);
    return min === undefined && max === undefined
      ? []
      : [{ columnId: id, type: "range", min, max }];
  });
}

/**
 * The rows every applying filter keeps, or the input array when none applies.
 * Values within one list are alternatives and both bounds are inclusive.
 */
export function filterRows<T, Id extends string>(
  rows: readonly T[],
  columns: readonly Column<T, Id>[],
  filters: readonly ColumnFilter<Id>[],
): readonly T[] {
  const active = activeFilters(columns, filters);
  const tests = columns.flatMap(({ id, filter: declared }) => {
    const filter = active.find(({ columnId }) => columnId === id);

    if (filter?.type === "values" && declared?.type === "values") {
      const wanted = new Set(filter.values);
      return [(row: T) => wanted.has(declared.read(row))];
    }
    if (filter?.type === "range" && declared?.type === "range") {
      const { min = -Infinity, max = Infinity } = filter;
      return [
        (row: T) => {
          const value = declared.read(row);
          return value >= min && value <= max;
        },
      ];
    }
    return [];
  });

  if (tests.length === 0) return rows;
  return rows.filter((row) => tests.every((test) => test(row)));
}

/** Each value of a column once, ordered as the column compares their first rows. */
export function distinctValues<T, Id extends string>(
  rows: readonly T[],
  column: Column<T, Id>,
  read: (row: T) => string,
): readonly string[] {
  // One row per value, so the column's own comparator can order the values.
  const byValue = new Map<string, T>();
  for (const row of rows) {
    const value = read(row);
    if (!byValue.has(value)) byValue.set(value, row);
  }
  return [...byValue]
    .sort(([, a], [, b]) => column.compare(a, b, "asc"))
    .map(([value]) => value);
}
