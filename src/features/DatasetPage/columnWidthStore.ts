import {
  validWidths,
  type ColumnWidths,
} from "../../components/DataTable/columnWidths";
import type { PageId } from "../../i18n/catalogs/en";

/** The one storage key each page's widths live under. */
function storageKey(page: PageId): string {
  return `yart-column-widths-${page}`;
}

/**
 * The widths saved for one page. A blocked store, broken JSON or a wrong
 * shape reads as nothing saved.
 *
 * ponytail: other tabs follow on reload only; a storage listener would fix that.
 */
export function readColumnWidths<Id extends string>(
  page: PageId,
  columnIds: readonly Id[],
): ColumnWidths<Id> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(localStorage.getItem(storageKey(page)) ?? "null");
  } catch {
    // An unreadable store is an empty one.
  }

  return validWidths(columnIds, parsed);
}

/** Saves one page's widths. A refused write is dropped. */
export function saveColumnWidths(page: PageId, widths: ColumnWidths): void {
  try {
    localStorage.setItem(storageKey(page), JSON.stringify(widths));
  } catch {
    // The widths on screen are right either way.
  }
}
