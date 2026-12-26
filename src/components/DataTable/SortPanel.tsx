import type { SortDirection } from "./tableState.js";

/** One sort in effect, as the sentences about several take it. */
export interface SortedColumn {
  readonly columnLabel: string;
  readonly direction: SortDirection;
}

/** The strings for sorting by several columns. */
export interface SortLabels {
  /** What the sort region announces for two or three sorts, first sort first. */
  readonly announcement: (sorts: readonly SortedColumn[]) => string;
  /** The caption's phrase for the same sorts. */
  readonly summary: (sorts: readonly SortedColumn[]) => string;
}
