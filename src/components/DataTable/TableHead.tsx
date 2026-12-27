import { useRef } from "react";

import { ChevronDownIcon, ChevronUpIcon } from "../icons.js";
import { cellClassName } from "./cellClassName.js";
import type { Column } from "./column.js";
import type { ColumnShare, ColumnSize } from "./columnWidths.js";
import { ResizeHandle } from "./ResizeHandle.js";
import styles from "./TableHead.module.scss";
import type { ColumnSort, SortDirection } from "./tableState.js";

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
  /** The sorts in effect, first sort first. */
  readonly sorts: readonly ColumnSort<Id>[];
  readonly onSortChange: (columnId: Id) => void;
  /** Takes a Shift+click, where the table sorts by several columns. */
  readonly onSortToggle?: ((columnId: Id) => void) | undefined;
}

/** The attribute's word for a direction. */
const ARIA_SORT: Readonly<Record<SortDirection, "ascending" | "descending">> = {
  asc: "ascending",
  desc: "descending",
};

/** The header row. A share, where there is one, replaces the column's own width. */
export function TableHead<T, Id extends string>({
  columns,
  hiddenIds,
  pinnedId,
  shares,
  sizes,
  onResize,
  sorts,
  onSortChange,
  onSortToggle,
}: TableHeadProps<T, Id>) {
  const visibleIds = columns
    .map(({ id }) => id)
    .filter((id) => !hiddenIds.includes(id));
  const lastId = visibleIds.at(-1);
  // Whether Shift was down at the last key event on a header button. Firefox
  // leaves it off the click a key press makes.
  const keyShift = useRef(false);

  return (
    <thead>
      {/* a11y: ARIA counts the header row, so it is row one and every body row
          is numbered after it. */}
      <tr aria-rowindex={1}>
        {columns.map((column, position) => {
          if (hiddenIds.includes(column.id)) return null;
          const rank = sorts.findIndex(
            ({ columnId }) => columnId === column.id,
          );
          const direction = sorts[rank]?.direction;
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
              // a11y: the first sort only, as the specification asks. The
              // caption and the live region state the whole order.
              aria-sort={
                rank === 0 && direction ? ARIA_SORT[direction] : undefined
              }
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
                  onClick={(event) => {
                    // A click with no pointer behind it has a detail of zero.
                    const shift =
                      event.shiftKey ||
                      (event.detail === 0 && keyShift.current);
                    if (shift && onSortToggle) onSortToggle(column.id);
                    else onSortChange(column.id);
                  }}
                  // These only record Shift; the button still makes the click.
                  onKeyDown={(event) => {
                    keyShift.current = event.shiftKey;
                  }}
                  onKeyUp={(event) => {
                    keyShift.current = event.shiftKey;
                  }}
                  onBlur={() => {
                    keyShift.current = false;
                  }}
                  // Shift+press extends a text selection. Stopping that also
                  // stops the focus, which is given back.
                  onMouseDown={
                    onSortToggle
                      ? (event) => {
                          if (!event.shiftKey) return;
                          event.preventDefault();
                          // As a press focuses: no scroll, no keyboard ring.
                          event.currentTarget.focus({
                            preventScroll: true,
                            focusVisible: false,
                          });
                        }
                      : undefined
                  }
                >
                  {column.label}
                  {direction === "asc" && <ChevronUpIcon />}
                  {direction === "desc" && <ChevronDownIcon />}
                  {
                    // a11y: hidden, so the button keeps its column's name.
                    sorts.length > 1 && rank !== -1 ? (
                      <span aria-hidden="true" className={styles.sortPosition}>
                        {rank + 1}
                      </span>
                    ) : null
                  }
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
