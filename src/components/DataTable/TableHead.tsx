import { ChevronDownIcon, ChevronUpIcon } from "../icons.js";
import { cellClassName } from "./cellClassName.js";
import type { Column } from "./column.js";
import type { ColumnShare, ColumnSize } from "./columnWidths.js";
import { ResizeHandle } from "./ResizeHandle.js";
import styles from "./TableHead.module.scss";
import type { SortDirection } from "./tableState.js";

interface TableHeadProps<T, Id extends string> {
  readonly columns: readonly Column<T, Id>[];
  readonly hiddenIds: readonly Id[];
  /** The column kept in view while the table scrolls sideways, if any. */
  readonly pinnedId: Id | undefined;
  /** A share per visible column, or none at all. */
  readonly shares: readonly ColumnShare<Id>[];
  /** Pixel widths for the narrow layout, for the columns that have one. */
  readonly sizes: readonly ColumnSize<Id>[];
  /** Puts a drag handle on every visible column but the last. */
  readonly onResize?:
    ((shares: readonly ColumnShare<Id>[]) => void) | undefined;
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

/** The header row. A share, where there is one, replaces the column's own width. */
export function TableHead<T, Id extends string>({
  columns,
  hiddenIds,
  pinnedId,
  shares,
  sizes,
  onResize,
  sortColumnId,
  sortDirection,
  onSortChange,
}: TableHeadProps<T, Id>) {
  const visibleIds = columns
    .map(({ id }) => id)
    .filter((id) => !hiddenIds.includes(id));
  const lastId = visibleIds[visibleIds.length - 1];

  return (
    <thead>
      {/* a11y: ARIA counts the header row, so it is row one and every body row
          is numbered after it. */}
      <tr aria-rowindex={1}>
        {columns.map((column, position) => {
          if (hiddenIds.includes(column.id)) return null;
          const isActive = sortColumnId === column.id;
          const columnDirection = isActive ? sortDirection : null;
          const share = shares.find(
            ({ columnId }) => columnId === column.id,
          )?.share;
          const size = sizes.find(
            ({ columnId }) => columnId === column.id,
          )?.size;

          return (
            <th
              key={column.id}
              scope="col"
              aria-colindex={hiddenIds.length > 0 ? position + 1 : undefined}
              className={cellClassName(column, pinnedId)}
              style={{
                width: share === undefined ? column.width : `${share}%`,
              }}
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
                  // On the button: a minimum on the cell would beat the
                  // pinned column's cap. The size counts the cell's padding.
                  style={
                    size === undefined
                      ? undefined
                      : {
                          minInlineSize: `calc(${size}px - 2 * var(--yart-space-4))`,
                        }
                  }
                  onClick={() => onSortChange(column.id)}
                >
                  {column.label}
                  {columnDirection === "asc" && <ChevronUpIcon />}
                  {columnDirection === "desc" && <ChevronDownIcon />}
                </button>
              }
              {onResize && column.id !== lastId ? (
                <ResizeHandle
                  visibleIds={visibleIds}
                  columnId={column.id}
                  onResize={onResize}
                />
              ) : null}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
