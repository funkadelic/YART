import type { Column } from "./column.js";
import styles from "./DataTable.module.scss";

/** A header or body cell's classes, undefined when it has none. */
export function cellClassName<T, Id extends string>(
  column: Column<T, Id>,
  pinnedId: Id | undefined,
): string | undefined {
  const names = [
    column.numeric && styles.numeric,
    column.id === pinnedId && styles.pinned,
  ].filter(Boolean);
  return names.length > 0 ? names.join(" ") : undefined;
}
