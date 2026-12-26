import {
  useLayoutEffect,
  useRef,
  type PointerEvent,
  type RefObject,
} from "react";
import {
  measuredShares,
  minimumShare,
  withShare,
  type ColumnShare,
} from "./columnWidths.js";
import styles from "./ResizeHandle.module.scss";

/** What a running drag holds. It lives in a ref, so a move renders nothing. */
interface Drag<Id extends string> {
  readonly pointerId: number;
  readonly startX: number;
  readonly cells: readonly HTMLTableCellElement[];
  /** The position of the column being dragged among the visible ones. */
  readonly at: number;
  readonly start: readonly ColumnShare<Id>[];
  current: readonly ColumnShare<Id>[];
  readonly minimum: number;
  /** Percent of the table per pixel, negative when reading right to left. */
  readonly factor: number;
}

/** Draws each cell at its share, on the property React never writes. */
function draw(
  cells: readonly HTMLTableCellElement[],
  shares: readonly ColumnShare[],
): void {
  cells.forEach((cell, position) => {
    cell.style.setProperty("inline-size", `${shares[position]!.share}%`);
  });
}

/** Ends any drag, which leaves the cells at whatever widths React holds. */
function finish<Id extends string>(
  drag: RefObject<Drag<Id> | null>,
): Drag<Id> | null {
  const ended = drag.current;
  ended?.cells.forEach((cell) => cell.style.removeProperty("inline-size"));
  drag.current = null;
  return ended;
}

interface ResizeHandleProps<Id extends string> {
  readonly visibleIds: readonly Id[];
  /** The column whose edge this is. It trades width with the next one. */
  readonly columnId: Id;
  readonly onResize: (shares: readonly ColumnShare<Id>[]) => void;
}

/** A header cell's edge, dragged by pointer and reported once on release. */
export function ResizeHandle<Id extends string>({
  visibleIds,
  columnId,
  onResize,
}: ResizeHandleProps<Id>) {
  const drag = useRef<Drag<Id> | null>(null);

  // A layout cleanup, so the widths are gone before the next paint.
  useLayoutEffect(
    () => () => {
      finish(drag);
    },
    [],
  );

  const press = (event: PointerEvent<HTMLSpanElement>) => {
    // macOS opens a context menu on Ctrl+click, which can swallow the release.
    if (event.button !== 0 || event.ctrlKey || !event.isPrimary) return;
    const handle = event.currentTarget;
    const cells = [...handle.closest("tr")!.cells];
    // Drawn widths mean a drag is running, on this handle or on another.
    if (cells.some((cell) => cell.style.getPropertyValue("inline-size")))
      return;
    const widths = cells.map((cell) => cell.getBoundingClientRect().width);
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (total === 0) return;

    // Keeps focus and text selection where they are.
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const at = visibleIds.indexOf(columnId);
    const start = measuredShares(visibleIds, widths);
    const rtl = getComputedStyle(cells[at]!).direction === "rtl";
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      cells,
      at,
      start,
      current: start,
      minimum: minimumShare(total),
      factor: (rtl ? -100 : 100) / total,
    };
    // Every column, so the first drag does not shift those it leaves alone.
    draw(cells, start);
  };

  const move = (event: PointerEvent<HTMLSpanElement>) => {
    const held = drag.current;
    if (held?.pointerId !== event.pointerId) return;
    // The button came up and no release arrived, so nothing is reported.
    if (event.buttons === 0) {
      finish(drag);
      return;
    }
    const { at, start, startX, factor, minimum } = held;
    // Over the start, so overshooting and coming back tracks the pointer.
    held.current = withShare(
      start,
      at,
      start[at]!.share + (event.clientX - startX) * factor,
      minimum,
    );
    draw(held.cells, held.current);
  };

  const release = (event: PointerEvent<HTMLSpanElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    const { at, start, current } = finish(drag)!;
    if (current[at]!.share !== start[at]!.share) onResize(current);
  };

  /** A canceled drag or a lost capture reports nothing. */
  const abandon = (event: PointerEvent<HTMLSpanElement>) => {
    if (drag.current?.pointerId === event.pointerId) finish(drag);
  };

  return (
    // a11y: a pointer shortcut for the width sliders, which are the control.
    <span
      className={styles.handle}
      aria-hidden="true"
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={abandon}
      onLostPointerCapture={abandon}
    />
  );
}
