import { useMemo } from "react";
import { useNarrowLayout } from "../../hooks/useNarrowLayout.js";
import {
  effectiveShares,
  validWidths,
  type ColumnShare,
  type ColumnWidths,
} from "./columnWidths.js";

/** The widths as the layout on screen draws them. */
export interface DrawnWidths<Id extends string> {
  readonly narrow: boolean;
  /** A share per visible column, or none at all. */
  readonly shares: readonly ColumnShare<Id>[];
}

/** Turns the widths prop into what is drawn. Shares are for wide screens only. */
export function useColumnWidths<Id extends string>({
  enabled,
  columnIds,
  visibleIds,
  columnWidths,
}: {
  readonly enabled: boolean;
  readonly columnIds: readonly Id[];
  readonly visibleIds: readonly Id[];
  readonly columnWidths: ColumnWidths<Id> | undefined;
}): DrawnWidths<Id> {
  const narrow = useNarrowLayout(enabled);
  const widths = useMemo(
    () => validWidths(columnIds, columnWidths),
    [columnIds, columnWidths],
  );

  return {
    narrow,
    shares: narrow ? [] : effectiveShares(visibleIds, widths.wide),
  };
}
