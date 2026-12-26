import { vi } from "vitest";

/** The pixel size asked for on a header cell's button, or 0. */
function buttonSize(cell: Element): number {
  const size = cell.querySelector("button")?.style.minInlineSize ?? "";
  return Number(/[\d.]+(?=px)/.exec(size)?.[0] ?? 0);
}

/**
 * Gives each header cell the width at its position, since jsdom lays nothing
 * out. With `grows`, a cell is never narrower than the size on its button.
 * Everything else measures zero, and the shared teardown restores it.
 */
export function layOutHeader(
  widths: readonly number[],
  { grows = false }: { readonly grows?: boolean } = {},
): void {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      let width = 0;
      if (this instanceof HTMLTableCellElement && this.tagName === "TH") {
        width = widths[this.cellIndex] ?? 0;
        if (grows) width = Math.max(width, buttonSize(this));
      }
      return { width } as DOMRect;
    },
  );
}
