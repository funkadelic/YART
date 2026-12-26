import { describe, expect, it } from "vitest";

import { collatorFor } from "../../i18n/format";
import { columns } from "./column";
import { rowComparator, sortRows } from "./sortRows";
import { by } from "../../test/sortKeys";

/**
 * A row type this module could plausibly be handed and the application never
 * will be. The module is generic over what it orders, so its own tests stay
 * clear of the application's rows.
 */
interface Part {
  sku: string;
  region: string;
  weight: number;
}

/**
 * A builder per column, because a builder rejects an id it has already issued
 * and the recording column below describes the region column a second time.
 * Every column here is handed to the sort on its own, never as an array.
 *
 * The collator names the base tag. The factory holds none, so every caller
 * states which reader's ordering it is building for, and nothing in this file
 * depends on which tag that is, only on there being exactly one.
 */
const col = () => columns<Part>(collatorFor("en-US"));

const REGION = col().key("region", { label: "Region" });
const WEIGHT = col().key("weight", { label: "Weight" });

/** Identity, as the module requires it: a string, unique per row. */
const partId = (part: Part) => part.sku;

function part(sku: string, region: string, weight: number): Part {
  return { sku, region, weight };
}

/**
 * A column whose comparator records every call. Used both to prove a supplied
 * comparator replaces the default and to prove the module does not call one at
 * all when there is nothing to order.
 */
function recordingColumn() {
  const calls: Array<[string, string, string]> = [];

  const column = col().key("region", {
    label: "Region",
    compare: (a, b, direction) => {
      calls.push([a, b, direction]);
      // Deliberately the reverse of the default, so a passing ordering
      // assertion cannot be explained by the default having run instead.
      return a === b ? 0 : a < b ? 1 : -1;
    },
  });

  return { column, calls };
}

describe("sortRows", () => {
  it("returns an empty set without consulting the column", () => {
    const { column, calls } = recordingColumn();

    expect(sortRows([], by(column, "asc"), partId)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("returns a single row without consulting the column", () => {
    const { column, calls } = recordingColumn();
    const rows = [part("a", "north", 1)];

    expect(sortRows(rows, by(column, "asc"), partId)).toEqual(rows);
    expect(calls).toEqual([]);
  });

  it("hands back the same array when there is no key", () => {
    const rows = [part("b", "south", 2), part("a", "north", 1)];

    // Identity, not equality: an unsorted table should not pay for a copy.
    expect(sortRows(rows, [], partId)).toBe(rows);
  });

  it("leaves the array it was given in its original order", () => {
    const rows = [part("b", "south", 2), part("a", "north", 1)];

    const sorted = sortRows(rows, by(REGION, "asc"), partId);

    expect(sorted).not.toBe(rows);
    expect(rows.map(partId)).toEqual(["b", "a"]);
    expect(sorted.map(partId)).toEqual(["a", "b"]);
  });

  it("breaks a tie on ascending identity in both directions", () => {
    // Same region on every row, so the tiebreak alone decides the order. It is
    // never flipped, so the two directions agree here.
    const rows = [
      part("c", "north", 3),
      part("a", "north", 1),
      part("b", "north", 2),
    ];

    expect(sortRows(rows, by(REGION, "asc"), partId).map(partId)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(sortRows(rows, by(REGION, "desc"), partId).map(partId)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  // getRowId must be injective, so this arm runs only for a broken one.
  // Returning equal keeps the input order.
  it("keeps arrival order for rows that share a column value and an identity", () => {
    const light = part("a", "north", 1);
    const heavy = part("a", "north", 2);

    expect(sortRows([light, heavy], by(REGION, "asc"), partId)).toEqual([
      light,
      heavy,
    ]);
    expect(sortRows([heavy, light], by(REGION, "asc"), partId)).toEqual([
      heavy,
      light,
    ]);
  });

  // A sort cannot see this: a comparator that answers 1 for equal ids also
  // keeps arrival order, so the result is asserted directly.
  it("reports rows sharing a column value and an identity as equal", () => {
    const light = part("a", "north", 1);
    const heavy = part("a", "north", 2);
    const compare = rowComparator(by(REGION, "asc"), partId);

    expect(compare(light, heavy)).toBe(0);
    expect(compare(heavy, light)).toBe(0);
  });

  it("produces the same order whichever order the rows arrive in", () => {
    // The set a search returns arrives in a different order every time, so an
    // ordering that depended on arrival would reshuffle rows the user did not
    // touch.
    const north = part("a", "north", 1);
    const south = part("b", "south", 2);
    const east = part("c", "east", 3);

    const expected = ["c", "a", "b"];

    expect(sortRows([north, south, east], by(REGION, "asc"), partId)).toEqual(
      sortRows([east, north, south], by(REGION, "asc"), partId),
    );
    expect(
      sortRows([south, east, north], by(REGION, "asc"), partId).map(partId),
    ).toEqual(expected);
  });

  it("uses a column's own comparator instead of the default", () => {
    const { column, calls } = recordingColumn();
    const rows = [part("a", "north", 1), part("b", "south", 2)];

    const sorted = sortRows(rows, by(column, "asc"), partId);

    expect(calls.length).toBeGreaterThan(0);
    // The default would order north before south ascending. The supplied
    // comparator reverses that, so this order can only come from it.
    expect(sorted.map(partId)).toEqual(["b", "a"]);
  });

  it("passes a column's own comparator the direction it was called with", () => {
    const { column, calls } = recordingColumn();
    const rows = [part("a", "north", 1), part("b", "south", 2)];

    sortRows(rows, by(column, "desc"), partId);

    // Which row the engine passes first is the engine's own business, so the
    // case asserts only that both reached the comparator and that the direction
    // came with them.
    expect(calls.length).toBeGreaterThan(0);
    for (const [first, second, direction] of calls) {
      expect([first, second].sort()).toEqual(["north", "south"]);
      expect(direction).toBe("desc");
    }
  });

  it("orders blanks last in both directions with the default comparator", () => {
    // If the direction were applied by negating a direction-free comparator,
    // blanks would lead the descending page.
    const rows = [
      part("a", "", 1),
      part("b", "north", 2),
      part("c", "south", 3),
    ];

    expect(sortRows(rows, by(REGION, "asc"), partId).map(partId)).toEqual([
      "b",
      "c",
      "a",
    ]);
    expect(sortRows(rows, by(REGION, "desc"), partId).map(partId)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  it("orders a numeric column by value rather than as text", () => {
    // Nine before ten, which a text ordering would reverse. The default
    // comparator decides this, so the case also pins that the factory wired one
    // in.
    const rows = [part("a", "north", 10), part("b", "south", 9)];

    expect(sortRows(rows, by(WEIGHT, "asc"), partId).map(partId)).toEqual([
      "b",
      "a",
    ]);
    expect(sortRows(rows, by(WEIGHT, "desc"), partId).map(partId)).toEqual([
      "a",
      "b",
    ]);
  });

  it("breaks a tie on the first key by the second, in its own direction", () => {
    const rows = [
      part("a", "south", 1),
      part("b", "north", 1),
      part("c", "north", 3),
      part("d", "", 2),
      part("e", "north", 1),
    ];
    const sorted = sortRows(
      rows,
      [...by(REGION, "asc"), ...by(WEIGHT, "desc")],
      partId,
    );

    // The blank region stays last, and the two full ties fall to identity.
    expect(sorted.map(partId)).toEqual(["c", "b", "e", "a", "d"]);
  });
});
