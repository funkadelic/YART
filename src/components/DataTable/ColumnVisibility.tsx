import { useId } from "react";
import type { Column } from "./column.js";
import styles from "./ColumnVisibility.module.scss";

interface ColumnVisibilityProps<T, Id extends string> {
  readonly columns: readonly Column<T, Id>[];
  readonly hiddenIds: readonly Id[];
  readonly onHiddenColumnsChange: (hiddenColumnIds: readonly Id[]) => void;
  readonly label: string;
}

/** A disclosure of one checkbox per column; the browser owns whether it is open. */
export function ColumnVisibility<T, Id extends string>({
  columns,
  hiddenIds,
  onHiddenColumnsChange,
  label,
}: ColumnVisibilityProps<T, Id>) {
  const summaryId = useId();
  const oneLeft = columns.length - hiddenIds.length === 1;

  return (
    <details className={styles.control}>
      <summary id={summaryId} className={styles.summary}>
        {label}
      </summary>
      <fieldset className={styles.options} aria-labelledby={summaryId}>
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
    </details>
  );
}
