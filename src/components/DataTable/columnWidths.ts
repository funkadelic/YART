// The column width types, and the one rule for which widths count.

/** One column's width above 768px. */
export interface ColumnShare<Id extends string = string> {
  readonly columnId: Id;
  /**
   * A percentage of the table from 0 to 100. 0, like any value outside that
   * range, counts as no share.
   */
  readonly share: number;
}

/** One column's width at 768px and below. */
export interface ColumnSize<Id extends string = string> {
  readonly columnId: Id;
  /** CSS pixels. 0, like any value not positive and finite, counts as no size. */
  readonly size: number;
}

/** The widths of both layouts, which never apply to each other. */
export interface ColumnWidths<Id extends string = string> {
  readonly wide: readonly ColumnShare<Id>[];
  readonly narrow: readonly ColumnSize<Id>[];
}

/** Each known column's first entry, kept if its number is above 0 and at most max. */
function validEntries<Id extends string>(
  columnIds: readonly Id[],
  list: unknown,
  field: "share" | "size",
  max: number,
): readonly (readonly [Id, number])[] {
  const entries: readonly unknown[] = Array.isArray(list) ? list : [];

  return columnIds.flatMap((columnId) => {
    const entry = entries.find(
      (item) =>
        (item as { columnId?: unknown } | null | undefined)?.columnId ===
        columnId,
    ) as Record<string, unknown> | undefined;
    const width = entry?.[field];

    return typeof width === "number" && width > 0 && width <= max
      ? [[columnId, width] as const]
      : [];
  });
}

/**
 * The usable widths in any value at all, in column order. This is where stored
 * and consumer input is checked: a bad entry is left out, never repaired.
 */
export function validWidths<Id extends string>(
  columnIds: readonly Id[],
  value: unknown,
): ColumnWidths<Id> {
  const lists = value as
    { wide?: unknown; narrow?: unknown } | null | undefined;

  return {
    wide: validEntries(columnIds, lists?.wide, "share", 100).map(
      ([columnId, share]) => ({ columnId, share }),
    ),
    // MAX_VALUE as the ceiling rules out Infinity.
    narrow: validEntries(
      columnIds,
      lists?.narrow,
      "size",
      Number.MAX_VALUE,
    ).map(([columnId, size]) => ({ columnId, size })),
  };
}

/**
 * The shares to draw: none, or one per visible column adding up to 100. A column
 * without one takes the average, or it would be drawn at 0px.
 */
export function effectiveShares<Id extends string>(
  visibleIds: readonly Id[],
  shares: readonly ColumnShare<Id>[],
): readonly ColumnShare<Id>[] {
  const given = visibleIds.map(
    (id) => shares.find(({ columnId }) => columnId === id)?.share,
  );
  const known = given.filter((share) => share !== undefined);
  if (known.length === 0) return [];

  const sum = known.reduce((total, share) => total + share, 0);
  const average = sum / known.length;
  const total = sum + average * (visibleIds.length - known.length);

  return visibleIds.map((columnId, position) => ({
    columnId,
    share: ((given[position] ?? average) * 100) / total,
  }));
}
