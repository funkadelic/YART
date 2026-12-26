import { vi } from "vitest";

/**
 * Gives each header cell the width at its position, since jsdom lays nothing
 * out. Everything else measures zero, and the shared teardown restores it.
 */
export function layOutHeader(widths: readonly number[]): void {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const width =
        this instanceof HTMLTableCellElement && this.tagName === "TH"
          ? (widths[this.cellIndex] ?? 0)
          : 0;
      return { width } as DOMRect;
    },
  );
}
