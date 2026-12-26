import { describe, expect, it } from "vitest";

import { collatorFor } from "../../i18n/format";
import { columns } from "./column";
import { activeFilters, filterRows } from "./filterRows";
import type { ColumnFilter } from "./tableState";

/** A row type the application never has. */
interface Part {
  sku: string;
  bin: string | null;
  qty: number | null;
}

const builder = columns<Part>(collatorFor("en-US"));

/** One column per filter kind, and one with none. */
const COLUMNS = [
  builder.key("sku", { label: "SKU" }),
  builder.key("bin", { label: "Bin", filter: "values" }),
  builder.key("qty", { label: "Quantity", filter: "range" }),
];

const PARTS: readonly Part[] = [
  { sku: "a", bin: "north", qty: 1 },
  { sku: "b", bin: "south", qty: 5 },
  { sku: "c", bin: null, qty: 9 },
  { sku: "d", bin: "north", qty: null },
];

/** A value list on the bin column. */
const bins = (...values: string[]) =>
  ({ columnId: "bin", type: "values", values }) as const;
/** A range on the quantity column. */
const qty = (bounds: { min?: number; max?: number }) =>
  ({ columnId: "qty", type: "range", ...bounds }) as const;

/** The stock numbers the filters leave. */
const left = (...filters: ColumnFilter<string>[]) =>
  filterRows(PARTS, COLUMNS, filters).map((part) => part.sku);

describe("activeFilters", () => {
  it("gives column order whatever order was given", () => {
    expect(activeFilters(COLUMNS, [qty({ min: 1 }), bins("north")])).toEqual([
      bins("north"),
      qty({ min: 1 }),
    ]);
  });

  it("keeps the first of two filters on one column", () => {
    expect(activeFilters(COLUMNS, [bins("north"), bins("south")])).toEqual([
      bins("north"),
    ]);
  });

  it.each<[string, ColumnFilter<string>]>([
    ["an unknown column", { ...bins("a"), columnId: "nope" }],
    ["a column with no filter", { ...bins("a"), columnId: "sku" }],
    ["the other kind", { ...bins("a"), columnId: "qty" }],
    ["an empty list", bins()],
    ["a range with no bound", qty({})],
    ["a bound that is not finite", qty({ min: Number.NaN, max: Infinity })],
  ])("drops %s", (_label, filter) => {
    expect(activeFilters(COLUMNS, [filter])).toEqual([]);
  });

  it("gives none for an absent list", () => {
    expect(activeFilters(COLUMNS, undefined)).toEqual([]);
  });
});

describe("filterRows", () => {
  it("takes the values of one list as alternatives", () => {
    expect(left(bins("north", "south"))).toEqual(["a", "b", "d"]);
  });

  it("matches a missing value as the empty string", () => {
    expect(left(bins(""))).toEqual(["c"]);
  });

  it("requires every column's filter to match", () => {
    expect(left(bins("north", "south"), qty({ min: 2 }))).toEqual(["b"]);
  });

  it("includes both bounds", () => {
    expect(left(qty({ min: 1, max: 5 }))).toEqual(["a", "b"]);
  });

  it("puts a missing number in no range, one open at the bottom included", () => {
    expect(left(qty({ max: 100 }))).toEqual(["a", "b", "c"]);
  });

  it("matches nothing for a reversed range", () => {
    expect(left(qty({ min: 9, max: 1 }))).toEqual([]);
  });

  it("returns the same array when nothing applies", () => {
    expect(filterRows(PARTS, COLUMNS, [])).toBe(PARTS);
    expect(
      filterRows(PARTS, COLUMNS, [{ ...bins("x"), columnId: "qty" }]),
    ).toBe(PARTS);
  });

  it("never mutates its input", () => {
    const rows = Object.freeze([...PARTS]);

    expect(filterRows(rows, COLUMNS, [bins("north")])).toHaveLength(2);
    expect(rows).toEqual(PARTS);
  });
});
