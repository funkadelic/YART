import { useMemo } from "react";
import { useNarrowLayout } from "../../hooks/useNarrowLayout.js";
import {
  effectiveShares,
  keptWidths,
  replaceEntries,
  resizedShares,
  type ColumnShare,
  type ColumnSize,
  type ColumnWidths,
} from "./columnWidths.js";
import type { ColumnWidthLabels } from "./ColumnWidthPanel.js";

/** The widths as the layout on screen draws them. */
export interface DrawnWidths<Id extends string> {
  readonly narrow: boolean;
  /** A share per visible column, or none at all. */
  readonly shares: readonly ColumnShare<Id>[];
  /** Saved pixel sizes, never one for the pinned column. */
  readonly sizes: readonly ColumnSize<Id>[];
  /** Reports new wide shares. A column not among them keeps its share. */
  readonly changeShares: (shares: readonly ColumnShare<Id>[]) => void;
  /** Reports one new narrow size, keeping every other entry. */
  readonly changeSize: (size: ColumnSize<Id>) => void;
  /** Reports the widths without those of the layout on screen. */
  readonly reset: () => void;
}

/** The drawn widths, and what the table needs to offer its controls. */
interface TableWidths<Id extends string> extends DrawnWidths<Id> {
  /** Whether the table takes widths at all, from the prop or the controls. */
  readonly sized: boolean;
  /** The panel's strings, or undefined where there is no panel. */
  readonly panelLabels: ColumnWidthLabels | undefined;
  /** Takes a drag. Never without the panel, which does the same without one. */
  readonly onResize: DrawnWidths<Id>["changeShares"] | undefined;
}

/** Turns the widths prop into what is drawn: shares when wide, sizes when not. */
export function useColumnWidths<Id extends string>({
  columnIds,
  visibleIds,
  columnWidths,
  pinnedId,
  onChange,
  labels,
}: {
  readonly columnIds: readonly Id[];
  readonly visibleIds: readonly Id[];
  readonly columnWidths: ColumnWidths<Id> | undefined;
  /** Takes no size, since its own cap decides how wide it gets. */
  readonly pinnedId: Id | undefined;
  readonly onChange: ((widths: ColumnWidths<Id>) => void) | undefined;
  readonly labels: ColumnWidthLabels | undefined;
}): TableWidths<Id> {
  const panelLabels = onChange ? labels : undefined;
  const sized = columnWidths !== undefined || panelLabels !== undefined;
  const narrow = useNarrowLayout(sized);
  // A column missing from the table for now keeps its entries in every report.
  const widths = useMemo(
    () => keptWidths(columnIds, columnWidths),
    [columnIds, columnWidths],
  );

  // Only the controls call this and the two below, and both need the callback.
  const changeShares = (shares: readonly ColumnShare<Id>[]) =>
    onChange!({
      ...widths,
      wide: resizedShares(columnIds, widths.wide, shares),
    });

  return {
    sized,
    panelLabels,
    onResize: panelLabels && !narrow ? changeShares : undefined,
    narrow,
    shares: narrow ? [] : effectiveShares(visibleIds, widths.wide),
    sizes: narrow
      ? widths.narrow.filter(({ columnId }) => columnId !== pinnedId)
      : [],
    changeShares,
    changeSize: (size) =>
      onChange!({ ...widths, narrow: replaceEntries(widths.narrow, [size]) }),
    reset: () => onChange!({ ...widths, [narrow ? "narrow" : "wide"]: [] }),
  };
}
