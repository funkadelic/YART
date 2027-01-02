import type { FocusEvent } from "react";
import styles from "./DataTable.module.scss";

/** Room for a focus ring, which the host draws outside its control. */
const FOCUS_RING_PX = 4;

/**
 * a11y: scrolls a keyboard-focused control out from under the pinned cell,
 * moving this table's own scroller and nothing else.
 */
export function revealFocused({
  currentTarget: table,
  target,
}: FocusEvent<HTMLTableElement>): void {
  // Portals bubble here too, and a pressed text field is :focus-visible.
  if (
    !table.contains(target) ||
    !target.matches(":focus-visible:not(:active)")
  ) {
    return;
  }
  const pinned = [
    ...table.querySelectorAll(`:scope > * > tr > .${styles.pinned}`),
  ];
  if (pinned.some((cell) => cell.contains(target))) return;
  // The header cell, which spans its column; one exists wherever a cell does.
  const pin = pinned[0]!.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  const rtl = getComputedStyle(table).direction === "rtl";
  const overlap = rtl ? box.right - pin.left : pin.right - box.left;
  // The table sits straight inside its scroller.
  const scroller = table.parentElement!;
  if (overlap > 0) {
    const shift = overlap + FOCUS_RING_PX;
    scroller.scrollLeft += rtl ? shift : -shift;
  }
  // WebKit scrolls to the control only after this event, and lands clear of
  // the pinned cell when told how much of the edge it covers. Undone before
  // focus moves on, or entering the pinned column would scroll the table.
  scroller.style.scrollPaddingInlineStart = `${pin.width + FOCUS_RING_PX}px`;
  const undone = new AbortController();
  const undo = () => {
    scroller.style.scrollPaddingInlineStart = "";
    undone.abort();
  };
  const { signal } = undone;
  target.addEventListener("blur", undo, { signal });
  // A control removed while focused may never blur, but Tab is still a key press.
  document.addEventListener("keydown", undo, { capture: true, signal });
}
