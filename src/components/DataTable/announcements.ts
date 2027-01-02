import { useState } from "react";
import type { DataTableLabels } from "./DataTable.js";
import type { SortedColumn } from "./SortPanel.js";

/** A link can carry a sort nobody pressed, so hasSorted gates the first. */
export function sortAnnouncement(
  labels: DataTableLabels,
  sorted: readonly SortedColumn[],
  hasSorted: boolean,
): string {
  if (!hasSorted) return "";
  const [first] = sorted;
  if (!first?.columnLabel) return labels.sortClearedAnnouncement;
  // More than one sort is only in effect with the labels for it.
  if (sorted.length > 1) return labels.sorts!.announcement(sorted);
  // The direction travels as a value, because which word it becomes is a
  // fact about a language.
  return labels.sortedAnnouncement(first.columnLabel, first.direction);
}

/**
 * Silent until settled, because a count mid-request or mid-sort names rows
 * about to go.
 */
export function resultsAnnouncement(
  labels: DataTableLabels,
  settled: boolean,
  shown: number,
  total: number,
): string {
  if (!settled) return "";
  if (total === 0) return labels.emptyAnnouncement;
  return labels.results(shown, total);
}

/** Describes the sort for the caption, whose words differ from the region's. */
export function sortSummary(
  labels: DataTableLabels,
  sorted: readonly SortedColumn[],
): string {
  const [first] = sorted;
  if (!first) return labels.unsorted;
  if (sorted.length > 1) return labels.sorts!.summary(sorted);
  return labels.sortSummary(first.columnLabel, first.direction);
}

/**
 * The text last seen while not held, returned while held. An undefined hold
 * returns the text as it is and stores nothing.
 */
function useHeldText(text: string, hold: boolean | undefined): string {
  const [held, setHeld] = useState("");
  if (hold === false && text !== held) setHeld(text);
  return hold ? held : text;
}

/** What the two live regions could say, and what decides whether they may. */
interface Announcements {
  readonly sort: string;
  readonly results: string;
  readonly served: boolean;
  readonly sorting: boolean;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly empty: boolean;
}

/**
 * a11y: a server's page holds both announcements until it arrives, so an
 * unchanged one is not spoken again. A sort that failed stays unannounced.
 */
export function useAnnouncements({
  sort,
  results,
  served,
  sorting,
  loading,
  failed,
  empty,
}: Announcements) {
  const sortText = useHeldText(
    sorting ? "" : sort,
    served ? loading || failed : undefined,
  );
  const resultsText = useHeldText(
    results,
    // Not over an empty answer, so a second one in a row is still spoken.
    served ? loading && !failed && !empty : undefined,
  );
  return { sortText, resultsText };
}
