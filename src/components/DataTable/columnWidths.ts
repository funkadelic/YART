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

/** The usable widths, with the other columns' entries after the table's own. */
export function keptWidths<Id extends string>(
  columnIds: readonly Id[],
  value: unknown,
): ColumnWidths<Id> {
  const lists = value as
    { wide?: unknown; narrow?: unknown } | null | undefined;
  const named = [lists?.wide, lists?.narrow]
    .flatMap((list): readonly unknown[] => (Array.isArray(list) ? list : []))
    .map((item) => (item as { columnId?: unknown } | null)?.columnId)
    .filter((id): id is Id => typeof id === "string");

  return validWidths([...new Set([...columnIds, ...named])], value);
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

/**
 * The narrowest a resize takes a column, since header words break mid-letter
 * below it. It stops a resize and is not a floor for rendering.
 */
export const MIN_COLUMN_REM = 6;

/**
 * Which column trades width with the one at `at`, and how far that one can go.
 * The last column trades with the one before it, the others with the next.
 */
export function shareLimits<Id extends string>(
  shares: readonly ColumnShare<Id>[],
  at: number,
  minimum: number,
) {
  const partner = at === shares.length - 1 ? at - 1 : at + 1;
  const own = shares[at]!.share;

  return {
    partner,
    low: Math.min(own, minimum),
    high: own + Math.max(shares[partner]!.share - minimum, 0),
  };
}

/** Sets one column's share within its limits, at its partner's expense. */
export function withShare<Id extends string>(
  shares: readonly ColumnShare<Id>[],
  at: number,
  share: number,
  minimum: number,
): readonly ColumnShare<Id>[] {
  const { partner, low, high } = shareLimits(shares, at, minimum);
  const difference = Math.min(Math.max(share, low), high) - shares[at]!.share;

  return shares.map((entry, position) => {
    if (position === at) {
      return { ...entry, share: entry.share + difference };
    }
    if (position === partner) {
      return { ...entry, share: entry.share - difference };
    }
    return entry;
  });
}

/** The list with `next` in place of its entries for the same columns. */
export function replaceEntries<Entry extends { readonly columnId: string }>(
  list: readonly Entry[],
  next: readonly Entry[],
): readonly Entry[] {
  const replaced = new Set(next.map(({ columnId }) => columnId));

  return [...list.filter(({ columnId }) => !replaced.has(columnId)), ...next];
}

/**
 * The shares to store after the shown columns are resized. With others hidden or
 * missing, all go on one scale of 100, so each of those keeps its share.
 */
export function resizedShares<Id extends string>(
  columnIds: readonly Id[],
  stored: readonly ColumnShare<Id>[],
  resized: readonly ColumnShare<Id>[],
): readonly ColumnShare<Id>[] {
  const ids = new Set([...columnIds, ...stored.map((entry) => entry.columnId)]);
  const all = effectiveShares([...ids], stored);
  if (all.length === 0 || resized.length === ids.size) {
    return replaceEntries(stored, resized);
  }

  const shown = new Set(resized.map(({ columnId }) => columnId));
  // What the shown columns hold of the whole table, which they keep.
  const held = all.reduce(
    (sum, { columnId, share }) => (shown.has(columnId) ? sum + share : sum),
    0,
  );

  return replaceEntries(
    all,
    resized.map((entry) => ({ ...entry, share: (entry.share * held) / 100 })),
  );
}

/** The minimum width as a percentage of a table this many pixels wide. */
export function minimumShare(tableWidth: number): number {
  const rem = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );

  return (MIN_COLUMN_REM * rem * 100) / tableWidth;
}

/** Measured pixel widths, in column order, as shares adding up to 100. */
export function measuredShares<Id extends string>(
  visibleIds: readonly Id[],
  widths: readonly number[],
): readonly ColumnShare<Id>[] {
  return effectiveShares(
    visibleIds,
    visibleIds.map((columnId, position) => ({
      columnId,
      share: widths[position]!,
    })),
  );
}
