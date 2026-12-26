import { useLayoutEffect, useState, type RefObject } from "react";
import type { Column } from "./column.js";
import { Disclosure } from "./ColumnFilters.js";
import {
  measuredShares,
  minimumShare,
  shareLimits,
  withShare,
} from "./columnWidths.js";
import type { DrawnWidths } from "./useColumnWidths.js";
import styles from "./ColumnFilters.module.scss";

/** The strings of the width controls. */
export interface ColumnWidthLabels {
  /** Names the disclosure that holds the sliders. */
  readonly control: string;
  /** Names one column's slider. */
  readonly width: (columnLabel: string) => string;
  /** Says a wide slider's value, as a share of the table. */
  readonly share: (percent: number) => string;
  /** Names the button that drops the widths of the layout on screen. */
  readonly reset: string;
}

/** The header cells' widths in pixels, measured again when one resizes. */
function useHeaderWidths(
  tableRef: RefObject<HTMLTableElement | null>,
  key: string,
): readonly number[] {
  const [measured, setMeasured] = useState<readonly number[]>([]);
  useLayoutEffect(() => {
    // The panel opens only once the table is mounted beside it.
    const cells = [
      ...tableRef.current!.querySelectorAll(":scope > thead > tr > th"),
    ];
    const measure = () =>
      setMeasured(cells.map((cell) => cell.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The cells, since a reset moves them while the table keeps its width.
    const observer = new ResizeObserver(measure);
    for (const cell of cells) observer.observe(cell);
    return () => observer.disconnect();
  }, [tableRef, key]);
  return measured;
}

interface ColumnWidthPanelProps<T, Id extends string> {
  /** The visible columns, in order. */
  readonly columns: readonly Column<T, Id>[];
  readonly widths: DrawnWidths<Id>;
  readonly tableRef: RefObject<HTMLTableElement | null>;
  readonly labels: ColumnWidthLabels;
}

/** The sliders and the reset button, measuring only while they are mounted. */
function WidthFields<T, Id extends string>({
  columns,
  widths,
  tableRef,
  labels,
  labelledBy,
}: ColumnWidthPanelProps<T, Id> & { readonly labelledBy: string }) {
  const ids = columns.map(({ id }) => id);
  const measured = useHeaderWidths(
    tableRef,
    JSON.stringify([widths.narrow, ids]),
  );
  const total = measured.reduce((sum, width) => sum + width, 0);
  // No slider over a table with no layout, or one measured for other columns.
  const laidOut = total > 0 && measured.length === columns.length;

  /** A share slider per column, given a neighbor to trade with. */
  const shareSliders = () => {
    if (columns.length < 2) return null;
    const shares = widths.shares.length
      ? widths.shares
      : measuredShares(ids, measured);
    const minimum = minimumShare(total);

    return columns.map((column, at) => {
      const { low, high } = shareLimits(shares, at, minimum);
      // Whole numbers, since a fractional min makes the steps fractional.
      const min = Math.ceil(low);
      const max = Math.max(Math.floor(high), min);
      const value = Math.min(Math.max(Math.round(shares[at]!.share), min), max);

      return (
        <label key={column.id} className={styles.slider}>
          {labels.width(column.label)}
          <input
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            aria-valuetext={labels.share(value)}
            onChange={(event) =>
              widths.changeShares(
                withShare(shares, at, Number(event.target.value), minimum),
              )
            }
          />
        </label>
      );
    });
  };

  return (
    <fieldset className={styles.panel} aria-labelledby={labelledBy}>
      {laidOut && !widths.narrow ? shareSliders() : null}
      {/* a11y: always enabled, so it never drops focus. */}
      <button type="button" className={styles.clear} onClick={widths.reset}>
        {labels.reset}
      </button>
    </fieldset>
  );
}

/**
 * A disclosure of native sliders for the column widths, with a reset for the
 * layout on screen.
 */
export function ColumnWidthPanel<T, Id extends string>(
  props: ColumnWidthPanelProps<T, Id>,
) {
  return (
    <div className={styles.filters}>
      <Disclosure label={props.labels.control}>
        {(summaryId) => <WidthFields {...props} labelledBy={summaryId} />}
      </Disclosure>
    </div>
  );
}
