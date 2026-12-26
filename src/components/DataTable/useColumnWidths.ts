import { useMemo } from "react";
import { useNarrowLayout } from "../../hooks/useNarrowLayout.js";
import {
  effectiveShares,
  validWidths,
  type ColumnShare,
  type ColumnSize,
  type ColumnWidths,
} from "./columnWidths.js";

/** The widths as the layout on screen draws them. */
export interface DrawnWidths<Id extends string> {
  readonly narrow: boolean;
  /** A share per visible column, or none at all. */
  readonly shares: readonly ColumnShare<Id>[];
  /** Saved pixel sizes, never one for the pinned column. */
  readonly sizes: readonly ColumnSize<Id>[];
}

/** Turns the widths prop into what is drawn: shares when wide, sizes when not. */
export function useColumnWidths<Id extends string>({
  enabled,
  columnIds,
  visibleIds,
  columnWidths,
  pinnedId,
}: {
  readonly enabled: boolean;
  readonly columnIds: readonly Id[];
  readonly visibleIds: readonly Id[];
  readonly columnWidths: ColumnWidths<Id> | undefined;
  /** Takes no size, since its own cap decides how wide it gets. */
  readonly pinnedId: Id | undefined;
}): DrawnWidths<Id> {
  const narrow = useNarrowLayout(enabled);
  const widths = useMemo(
    () => validWidths(columnIds, columnWidths),
    [columnIds, columnWidths],
  );

  return {
    narrow,
    shares: narrow ? [] : effectiveShares(visibleIds, widths.wide),
    sizes: narrow
      ? widths.narrow.filter(({ columnId }) => columnId !== pinnedId)
      : [],
  };
}
