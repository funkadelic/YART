import {
  validWidths,
  type ColumnWidths,
} from "../../components/DataTable/columnWidths";
import type { DomainId } from "../../i18n/catalogs/en";

/** The one storage key each dataset's widths live under. */
function storageKey(domain: DomainId): string {
  return `yart-column-widths-${domain}`;
}

/**
 * The widths saved for one dataset. A blocked store, broken JSON or a wrong
 * shape reads as nothing saved.
 *
 * ponytail: other tabs follow on reload only; a storage listener would fix that.
 */
export function readColumnWidths<Id extends string>(
  domain: DomainId,
  columnIds: readonly Id[],
): ColumnWidths<Id> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(localStorage.getItem(storageKey(domain)) ?? "null");
  } catch {
    // An unreadable store is an empty one.
  }

  return validWidths(columnIds, parsed);
}

/** Saves one dataset's widths. A refused write is dropped. */
export function saveColumnWidths(domain: DomainId, widths: ColumnWidths): void {
  try {
    localStorage.setItem(storageKey(domain), JSON.stringify(widths));
  } catch {
    // The widths on screen are right either way.
  }
}
