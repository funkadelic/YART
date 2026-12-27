import type { Column } from "./column.js";
import styles from "./TableControls.module.scss";

interface ColumnVisibilityProps<T, Id extends string> {
  readonly columns: readonly Column<T, Id>[];
  readonly hiddenIds: readonly Id[];
  readonly onHiddenColumnsChange: (hiddenColumnIds: readonly Id[]) => void;
  /** The id of the text that names the group. */
  readonly labelledBy: string;
}

/** One checkbox per column, checked while the column is on screen. */
export function ColumnVisibility<T, Id extends string>({
  columns,
  hiddenIds,
  onHiddenColumnsChange,
  labelledBy,
}: ColumnVisibilityProps<T, Id>) {
  const oneLeft = columns.length - hiddenIds.length === 1;

  return (
    <fieldset className={styles.fields} aria-labelledby={labelledBy}>
      {columns.map((column) => {
        const hidden = hiddenIds.includes(column.id);
        return (
          <label key={column.id} className={styles.option}>
            <input
              type="checkbox"
              checked={!hidden}
              // a11y: native disabled, since the press that disables this box
              // lands on another one, which keeps the focus.
              disabled={!hidden && oneLeft}
              onChange={() =>
                // This column's membership flips; filtering keeps column order.
                onHiddenColumnsChange(
                  columns
                    .map(({ id }) => id)
                    .filter((id) =>
                      id === column.id ? !hidden : hiddenIds.includes(id),
                    ),
                )
              }
            />
            {column.label}
          </label>
        );
      })}
    </fieldset>
  );
}
