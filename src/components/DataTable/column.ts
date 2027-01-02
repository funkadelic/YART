import type { ReactNode } from "react";

import { compareValues } from "../compareRows.js";
import type { SortDirection } from "./tableState.js";

/** Its value type is fused into the two functions below, then erased. */
export interface Column<T, Id extends string = string> {
  /** Unique within its array: a repeat collides on React's own cell key. */
  readonly id: Id;
  readonly label: string;
  /**
   * A CSS width for the header cell. Nothing here sets it, a virtualizer may
   * read it later, and a reader's own width replaces it.
   */
  readonly width?: string | undefined;
  /** The column carries a number. The table decides what that looks like. */
  readonly numeric?: boolean | undefined;
  readonly renderCell: (row: T) => ReactNode;
  readonly compare: (a: T, b: T, direction: SortDirection) => number;
  /** How the column filters, with the value it is filtered on. */
  readonly filter?:
    | { readonly type: "values"; readonly read: (row: T) => string }
    | { readonly type: "range"; readonly read: (row: T) => number }
    | undefined;
  /** The value a download holds, unformatted. Without it the column is left out. */
  readonly exportValue?: ((row: T) => unknown) | undefined;
}

/**
 * What a caller supplies. The comparator takes the direction itself, because
 * blanks sort last in both.
 *
 * ponytail: a caller-supplied comparator keeps the three parameters it has
 * always had and never receives the collator, and the one in this tree that
 * collates text needs no fourth. A feature builder already builds a collator to
 * hand to this factory, so a comparator declared in that same body closes over
 * it. Widen these options only for a caller that cannot do that.
 */
export interface ColumnOptions<T, V> {
  readonly label: string;
  readonly width?: string | undefined;
  readonly numeric?: boolean | undefined;
  /** A list of the column's values, or, for numbers, a minimum and maximum. */
  readonly filter?:
    | "values"
    | ([V] extends [number | null | undefined] ? "range" : never)
    | undefined;
  readonly renderCell?: ((value: V, row: T) => ReactNode) | undefined;
  readonly compare?:
    ((a: V, b: V, direction: SortDirection) => number) | undefined;
  /** What a download holds instead of the column's own value. */
  readonly exportValue?:
    ((value: V, row: T) => string | number | null | undefined) | undefined;
}

/**
 * A value as the default cell paints it. A nullish one is empty, so no cell
 * reads "null"; NaN is left visible, though the comparator calls it blank.
 */
function cellText<V>(value: V): string {
  return value == null ? "" : String(value);
}

/** The column's filter with its accessor fused in. */
function fusedFilter<T, V>(
  type: "values" | "range" | undefined,
  read: (row: T) => V,
): Column<T>["filter"] {
  if (type === "values") return { type, read: (row) => cellText(read(row)) };
  if (type === "range") {
    return {
      type,
      read: (row) => {
        const value = read(row);
        // NaN, so a row without a number is in no range.
        return typeof value === "number" ? value : Number.NaN;
      },
    };
  }
  return undefined;
}

/**
 * Builds columns for one row type. Curried because TypeScript infers all of a
 * call's type arguments or none, so an array carries its literal id union with
 * no assertion. One builder per table, and it throws on a repeated id.
 */
export function columns<T>(collator: Intl.Collator) {
  const issued = new Set<string>();

  /** The one place the accessor is fused into the renderer, comparator and filter. */
  function build<Id extends string, V>(
    id: Id,
    read: (row: T) => V,
    options: ColumnOptions<T, V>,
  ): Column<T, Id> {
    if (issued.has(id)) {
      throw new Error(`Duplicate column id: ${id}`);
    }
    issued.add(id);

    const { renderCell, compare, exportValue } = options;

    return {
      id,
      label: options.label,
      width: options.width,
      numeric: options.numeric,
      renderCell: renderCell
        ? (row) => renderCell(read(row), row)
        : (row) => cellText(read(row)),
      compare: compare
        ? (a, b, direction) => compare(read(a), read(b), direction)
        : (a, b, direction) =>
            compareValues(read(a), read(b), direction, collator),
      filter: fusedFilter(options.filter, read),
      exportValue: exportValue ? (row) => exportValue(read(row), row) : read,
    };
  }

  return {
    /** A column over one of the row type's own string keys. */
    key<const Id extends Extract<keyof T, string>>(
      id: Id,
      options: ColumnOptions<T, T[Id]>,
    ) {
      return build<Id, T[Id]>(id, (row) => row[id], options);
    },

    /** A computed column: its id is free of the row type, its value inferred. */
    accessor<const Id extends string, V>(
      id: Id,
      read: (row: T) => V,
      options: ColumnOptions<T, V>,
    ) {
      return build<Id, V>(id, read, options);
    },
  };
}
