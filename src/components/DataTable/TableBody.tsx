import type { Column } from "./column.js";
import styles from "./DataTable.module.scss";

interface TableBodyProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly columns: readonly Column<T, Id>[];
  readonly hiddenIds: readonly Id[];
  readonly getRowId: (row: T) => string;
  /** The aria-rowindex of this page's first row, counted from the whole set. */
  readonly firstRowIndex: number;
}

/** The data rows, each cell produced by its own column's renderer. */
export function TableBody<T, Id extends string>({
  rows,
  columns,
  hiddenIds,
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
                className={column.numeric ? styles.numeric : undefined}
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
