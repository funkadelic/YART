import { useLayoutEffect, useState } from "react";
import type { Column } from "./column.js";
import {
  measuredShares,
  minimumShare,
  shareLimits,
  withShare,
} from "./columnWidths.js";
import type { DrawnWidths } from "./useColumnWidths.js";
import styles from "./TableControls.module.scss";

/** The strings of the width controls. */
export interface ColumnWidthLabels {
  /** Names the sliders, or their menu where it holds nothing else. */
  readonly control: string;
  /** Names one column's slider. */
  readonly width: (columnLabel: string) => string;
  /** Says a wide slider's value, as a share of the table. */
  readonly share: (percent: number) => string;
  /** Says a narrow slider's value, in pixels. */
  readonly size: (pixels: number) => string;
  /** Names the button that drops the widths of the layout on screen. */
  readonly reset: string;
}

/** A narrow slider's step in pixels. */
const SIZE_STEP = 8;

/** A narrow slider's upper end in pixels, unless its column or size is wider. */
const MAX_SIZE = 480;

/** The value, or the end of the slider it lies beyond. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The lowest value a whole number of steps below `size`, at `least` or above. */
function stepStart(size: number, least: number): number {
  return size - Math.floor((size - least) / SIZE_STEP) * SIZE_STEP;
}

/** A header cell's width without any size of its own. */
function ownWidth(cell: Element): number {
  // The sort button, which is where a size is written.
  const button = cell.querySelector<HTMLElement>(":scope > button")!;
  const size = button.style.minInlineSize;
  button.style.minInlineSize = "";
  const { width } = cell.getBoundingClientRect();
  button.style.minInlineSize = size;
  return width;
}

/** Every header cell's own width, with the table left scrolled where it was. */
function ownWidths(
  table: HTMLTableElement,
  cells: readonly Element[],
): readonly number[] {
  // The table sits straight inside its scroller.
  const scroller = table.parentElement!;
  // Reading a width narrows the table for a moment, which clamps the scroll.
  const { scrollLeft } = scroller;
  // One cell at a time, so each is measured beside the others' sizes.
  const widths = cells.map(ownWidth);
  scroller.scrollLeft = scrollLeft;
  return widths;
}

/**
 * The header cells' widths in pixels, measured again when one resizes or other
 * rows come on screen, since a saved size can hold a cell while they change.
 */
function useHeaderWidths(
  table: HTMLTableElement | null,
  key: string,
  rows: readonly unknown[],
): readonly number[] {
  const [measured, setMeasured] = useState<readonly number[]>([]);
  useLayoutEffect(() => {
    // State, not a ref: a re-shown table is handed back after this effect runs.
    if (!table) return;
    const cells = [...table.querySelectorAll(":scope > thead > tr > th")];
    const measure = () => setMeasured(ownWidths(table, cells));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // The cells, since a reset moves them while the table keeps its width.
    const observer = new ResizeObserver(measure);
    for (const cell of cells) observer.observe(cell);
    return () => observer.disconnect();
  }, [table, key, rows]);
  return measured;
}

interface SliderProps {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  /** What the value means, for assistive technology. */
  readonly text: string;
  readonly onChange: (value: number) => void;
}

/** A named native range input. */
function Slider({ label, text, onChange, ...range }: SliderProps) {
  return (
    <label className={styles.slider}>
      {label}
      <input
        type="range"
        {...range}
        aria-valuetext={text}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

interface WidthFieldsProps<T, Id extends string> {
  /** The visible columns, in order. */
  readonly columns: readonly Column<T, Id>[];
  readonly widths: DrawnWidths<Id>;
  /** Gets no narrow slider, since its cap wins over any size. */
  readonly pinnedId: Id | undefined;
  /** The rows on screen, whose content sets how narrow a column can go. */
  readonly rows: readonly T[];
  /** The table being measured, null while none is mounted. */
  readonly table: HTMLTableElement | null;
  readonly labels: ColumnWidthLabels;
  /** The id of the text that names the group, which otherwise names itself. */
  readonly labelledBy: string | undefined;
}

/** The sliders and the reset button, measuring only while they are mounted. */
export function WidthFields<T, Id extends string>({
  columns,
  widths,
  pinnedId,
  rows,
  table,
  labels,
  labelledBy,
}: WidthFieldsProps<T, Id>) {
  // How far each narrow slider reached when last moved, or its end would follow
  // a shrinking size down.
  const [reached, setReached] = useState<ReadonlyMap<Id, number>>(new Map());
  const ids = columns.map(({ id }) => id);
  const measured = useHeaderWidths(
    table,
    // The labels too, since a language switch changes what a header holds.
    JSON.stringify([
      widths.narrow,
      columns.map(({ id, label }) => [id, label]),
    ]),
    rows,
  );
  const total = measured.reduce((sum, width) => sum + width, 0);
  // No slider without a table, without layout, or measured for other columns.
  const laidOut =
    table !== null && total > 0 && measured.length === columns.length;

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
      const value = clamp(Math.round(shares[at]!.share), min, max);

      return (
        <Slider
          key={column.id}
          label={labels.width(column.label)}
          min={min}
          max={max}
          step={1}
          value={value}
          text={labels.share(value)}
          onChange={(share) =>
            widths.changeShares(withShare(shares, at, share, minimum))
          }
        />
      );
    });
  };

  /** A pixel slider per column but the pinned one. */
  const sizeSliders = () =>
    columns.map((column, at) => {
      if (column.id === pinnedId) return null;
      // A size under the column's own width would move nothing.
      const own = Math.ceil(measured[at]!);
      const stored = widths.sizes.find(
        ({ columnId }) => columnId === column.id,
      )?.size;
      const value = Math.max(Math.round(stored ?? own), own);
      // A saved size is on a step, so the slider says the width it has.
      const min = stepStart(value, own);
      const max = Math.max(MAX_SIZE, value, reached.get(column.id) ?? 0);

      return (
        <Slider
          key={column.id}
          label={labels.width(column.label)}
          min={min}
          max={max}
          step={SIZE_STEP}
          value={value}
          text={labels.size(value)}
          onChange={(size) => {
            setReached((held) => new Map(held).set(column.id, max));
            widths.changeSize({ columnId: column.id, size });
          }}
        />
      );
    });

  /** The sliders of the layout on screen. */
  const sliders = () => (widths.narrow ? sizeSliders() : shareSliders());

  return (
    <fieldset className={styles.fields} aria-labelledby={labelledBy}>
      {labelledBy === undefined ? (
        <legend className={styles.heading}>{labels.control}</legend>
      ) : null}
      {laidOut ? sliders() : null}
      {/* a11y: always enabled, so it never drops focus. */}
      <button type="button" className={styles.reset} onClick={widths.reset}>
        {labels.reset}
      </button>
    </fieldset>
  );
}
