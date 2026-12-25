import { cellClassName } from "./cellClassName.js";
import type { Column } from "./column.js";

interface TableBodyProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly columns: readonly Column<T, Id>[];
  readonly hiddenIds: readonly Id[];
  /** The column kept in view while the table scrolls sideways, if any. */
  readonly pinnedId: Id | undefined;
  readonly getRowId: (row: T) => string;
  /** The aria-rowindex of this page's first row, counted from the whole set. */
  readonly firstRowIndex: number;
}

/** The data rows, each cell produced by its own column's renderer. */
export function TableBody<T, Id extends string>({
  rows,
  columns,
  hiddenIds,
  pinnedId,
  getRowId,
  firstRowIndex,
}: TableBodyProps<T, Id>) {
  return (
    <tbody>
      {rows.map((row, index) => (
        <tr key={getRowId(row)} aria-rowindex={firstRowIndex + index}>
          {columns.map((column, position) =>
            hiddenIds.includes(column.id) ? null : (
              <td
                key={column.id}
                className={cellClassName(column, pinnedId)}
                aria-colindex={hiddenIds.length > 0 ? position + 1 : undefined}
              >
                {column.renderCell(row)}
              </td>
            ),
          )}
        </tr>
      ))}
    </tbody>
  );
}
