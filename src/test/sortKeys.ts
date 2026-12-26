import type { Column } from "../components/DataTable/column";
import type { SortKey } from "../components/DataTable/sortRows";
import type { SortDirection } from "../components/DataTable/tableState";

/** The one-key list the sort modules take. */
export function by<T, Id extends string>(
  column: Column<T, Id>,
  direction: SortDirection,
): readonly SortKey<T, Id>[] {
  return [{ column, direction }];
}
