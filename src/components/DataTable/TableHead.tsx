import { ChevronDownIcon, ChevronUpIcon } from "../icons.js";
import type { Column } from "./column.js";
import tableStyles from "./DataTable.module.scss";
import styles from "./TableHead.module.scss";
import type { SortDirection } from "./tableState.js";

interface TableHeadProps<T, Id extends string> {
  readonly columns: readonly Column<T, Id>[];
  readonly hiddenIds: readonly Id[];
  readonly sortColumnId: Id | null;
  readonly sortDirection: SortDirection | null;
  readonly onSortChange: (columnId: Id) => void;
}

/** Only the sorted column carries the attribute; an inactive one omits it. */
function ariaSort(
  direction: SortDirection | null,
): "ascending" | "descending" | undefined {
  if (direction === "asc") return "ascending";
  if (direction === "desc") return "descending";
  return undefined;
}

/** The header row. The width is applied as a style object. */
export function TableHead<T, Id extends string>({
  columns,
  hiddenIds,
  sortColumnId,
  sortDirection,
  onSortChange,
}: TableHeadProps<T, Id>) {
  return (
    <thead>
      {/* a11y: ARIA counts the header row, so it is row one and every body row
          is numbered after it. */}
      <tr aria-rowindex={1}>
        {columns.map((column, position) => {
          if (hiddenIds.includes(column.id)) return null;
          const isActive = sortColumnId === column.id;
          const columnDirection = isActive ? sortDirection : null;

          return (
            <th
              key={column.id}
              scope="col"
              aria-colindex={hiddenIds.length > 0 ? position + 1 : undefined}
              className={column.numeric ? tableStyles.numeric : undefined}
              style={{ width: column.width }}
              aria-sort={ariaSort(columnDirection)}
            >
              {
                // a11y: the accessible name is the column label alone, so the
                // control keeps one identity across presses. The sort state is
                // carried by the header cell's own attribute, where the
                // specification puts it, and announced by the live region
                // outside this component. The button handles Enter and Space
                // itself; a manual key handler alongside it would fire twice.
                <button
                  type="button"
                  className={
                    column.numeric
                      ? `${styles.sortButton} ${styles.sortButtonNumeric}`
                      : styles.sortButton
                  }
                  onClick={() => onSortChange(column.id)}
                >
                  {column.label}
                  {columnDirection === "asc" && <ChevronUpIcon />}
                  {columnDirection === "desc" && <ChevronDownIcon />}
                </button>
              }
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
