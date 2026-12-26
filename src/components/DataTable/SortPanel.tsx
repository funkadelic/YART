import type { Column } from "./column.js";
import { Disclosure } from "./ColumnFilters.js";
import {
  MAX_SORTS,
  type ColumnSort,
  type SortDirection,
} from "./tableState.js";
import styles from "./ColumnFilters.module.scss";

/** One sort in effect, as the sentences about several take it. */
export interface SortedColumn {
  readonly columnLabel: string;
  readonly direction: SortDirection;
}

/** The strings for sorting by several columns. */
export interface SortLabels {
  /** Names the disclosure that holds the sort rows. */
  readonly control: string;
  /** Names a row's column select, counting from 1. */
  readonly column: (position: number) => string;
  /** Names a row's direction select, counting from 1. */
  readonly direction: (position: number) => string;
  /** The column choice that removes a row. */
  readonly none: string;
  /** The two direction choices. */
  readonly ascending: string;
  readonly descending: string;
  /** What the sort region announces for two or three sorts, first sort first. */
  readonly announcement: (sorts: readonly SortedColumn[]) => string;
  /** The caption's phrase for the same sorts. */
  readonly summary: (sorts: readonly SortedColumn[]) => string;
}

interface SortPanelProps<T, Id extends string> {
  /** Every column, hidden ones included, since a sort on one still applies. */
  readonly columns: readonly Column<T, Id>[];
  /** The sorts in effect, first sort first. */
  readonly sorts: readonly ColumnSort<Id>[];
  readonly onSortsChange: (sorts: readonly ColumnSort<Id>[]) => void;
  readonly labels: SortLabels;
}

/** One row of selects per sort, and an empty one while another can be added. */
function SortFields<T, Id extends string>({
  columns,
  sorts,
  onSortsChange,
  labels,
  labelledBy,
}: SortPanelProps<T, Id> & { readonly labelledBy: string }) {
  const count = Math.min(sorts.length + 1, MAX_SORTS, columns.length);

  return (
    <fieldset className={styles.panel} aria-labelledby={labelledBy}>
      {/* Keyed by position, so focus stays on the select that changed. */}
      {Array.from({ length: count }, (_, at) => {
        const sort = sorts[at];
        const open = columns.filter(
          ({ id }) =>
            id === sort?.columnId ||
            !sorts.some(({ columnId }) => columnId === id),
        );

        return (
          <div key={at} className={styles.bounds}>
            <label className={styles.bound}>
              {labels.column(at + 1)}
              <select
                className={styles.field}
                value={sort?.columnId ?? ""}
                onChange={(event) => {
                  const columnId = event.target.value as Id | "";
                  onSortsChange(
                    columnId === ""
                      ? sorts.toSpliced(at, 1)
                      : sorts.toSpliced(at, 1, {
                          columnId,
                          direction: sort?.direction ?? "asc",
                        }),
                  );
                }}
              >
                {/* Not before a later sort, or arrowing past it would move
                    that sort into this row and lose the order. */}
                <option value="" disabled={at < sorts.length - 1}>
                  {labels.none}
                </option>
                {open.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.bound}>
              {labels.direction(at + 1)}
              <select
                className={styles.field}
                value={sort?.direction ?? "asc"}
                // Nothing to turn until a column is chosen.
                disabled={!sort}
                onChange={(event) =>
                  onSortsChange(
                    sorts.with(at, {
                      columnId: sort!.columnId,
                      direction: event.target.value as SortDirection,
                    }),
                  )
                }
              >
                <option value="asc">{labels.ascending}</option>
                <option value="desc">{labels.descending}</option>
              </select>
            </label>
          </div>
        );
      })}
    </fieldset>
  );
}

/**
 * A disclosure of native selects, which sorts without a Shift+click. Nothing
 * until the rows have arrived and both the handler and the labels are there.
 */
export function SortPanel<T, Id extends string>({
  columns,
  sorts,
  onSortsChange,
  datasetReady,
  labels,
}: Pick<SortPanelProps<T, Id>, "columns" | "sorts"> & {
  readonly onSortsChange: SortPanelProps<T, Id>["onSortsChange"] | undefined;
  readonly datasetReady: boolean;
  readonly labels: SortLabels | undefined;
}) {
  if (!datasetReady || !onSortsChange || !labels) return null;

  return (
    <div className={styles.filters}>
      <Disclosure label={labels.control}>
        {(summaryId) => (
          <SortFields
            columns={columns}
            sorts={sorts}
            onSortsChange={onSortsChange}
            labels={labels}
            labelledBy={summaryId}
          />
        )}
      </Disclosure>
    </div>
  );
}
