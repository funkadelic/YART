import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { collatorFor } from "../../i18n/format";
import { columns } from "./column";
import { sortRows } from "./sortRows";
import type { SortDirection } from "./tableState";
import { by } from "../../test/sortKeys";

// Fixed seed, so a failure names an input that can be run again and the gate
// cannot flake. Change it to search elsewhere.
const RUNS = { seed: 20260915, numRuns: 200 };

/**
 * A row type this module could plausibly be handed and the application never
 * will be, the same shape the example suite beside this one uses.
 */
interface Part {
  sku: string;
  region: string;
  weight: number;
}

const EN = collatorFor("en-US");

// A builder per column, because a builder rejects an id it has already issued.
const REGION = columns<Part>(EN).key("region", { label: "Region" });
const WEIGHT = columns<Part>(EN).key("weight", { label: "Weight" });

const column = fc.constantFrom(REGION, WEIGHT);

// The column paired with the field it sorts on, for the one law that has to
// read the values rather than the row identities.
const sortable = fc.constantFrom(
  { column: REGION, keyOf: (part: Part): string | number => part.region },
  { column: WEIGHT, keyOf: (part: Part): string | number => part.weight },
);

const direction = fc.constantFrom("asc" as const, "desc" as const);

// One to three keys, a column possibly named twice.
const sorts = fc.array(fc.record({ column, direction }), {
  minLength: 1,
  maxLength: 3,
});

const partId = (part: Part) => part.sku;

// Both sortable fields come from a handful of values, so most generated sets
// carry ties and blanks for the identity tiebreak to decide.
const parts = fc.uniqueArray(
  fc.record({
    sku: fc.string({ minLength: 1 }),
    region: fc.constantFrom("", "north", "south", "east"),
    weight: fc.integer({ min: 0, max: 3 }),
  }),
  { selector: (part) => part.sku },
);

// The same set twice, in two arrival orders. A search returns its rows in a
// different order every time, so an ordering that read the arrival would
// reshuffle rows the reader never touched.
const arrivals = parts.chain((rows) =>
  fc.tuple(
    fc.constant(rows),
    fc.shuffledSubarray(rows, {
      minLength: rows.length,
      maxLength: rows.length,
    }),
  ),
);

describe("sortRows", () => {
  it("hands back the rows it was given and no others", () => {
    fc.assert(
      fc.property(parts, column, direction, (rows, sortBy, sortDirection) => {
        const sorted = sortRows(rows, by(sortBy, sortDirection), partId);

        expect(sorted).toHaveLength(rows.length);
        expect(sorted.map(partId).toSorted()).toEqual(
          rows.map(partId).toSorted(),
        );
      }),
      RUNS,
    );
  });

  it("orders a set the same way whichever order it arrives in", () => {
    fc.assert(
      fc.property(
        arrivals,
        column,
        direction,
        ([rows, shuffled], sortBy, sortDirection) => {
          expect(
            sortRows(shuffled, by(sortBy, sortDirection), partId).map(partId),
          ).toEqual(
            sortRows(rows, by(sortBy, sortDirection), partId).map(partId),
          );
        },
      ),
      RUNS,
    );
  });

  // The one law the direction flip implements. The three above hold whichever
  // way the sort runs, so a comparator that ignored the direction passed all of
  // them. Read as keys rather than rows, because tied keys are equal and so
  // reverse exactly, while the identity tiebreak is never flipped.
  it("reverses the present keys when the direction turns", () => {
    fc.assert(
      fc.property(parts, sortable, (rows, { column: sortBy, keyOf }) => {
        const present = (direction: SortDirection) =>
          sortRows(rows, by(sortBy, direction), partId)
            .map(keyOf)
            .filter((key) => key !== "");

        expect(present("desc")).toEqual([...present("asc")].reverse());
      }),
      RUNS,
    );
  });

  it("leaves an order it already produced alone", () => {
    fc.assert(
      fc.property(parts, column, direction, (rows, sortBy, sortDirection) => {
        const sorted = sortRows(rows, by(sortBy, sortDirection), partId);

        expect(
          sortRows(sorted, by(sortBy, sortDirection), partId).map(partId),
        ).toEqual(sorted.map(partId));
      }),
      RUNS,
    );
  });

  it("chains keys as stable sorts applied from the last to the first", () => {
    fc.assert(
      fc.property(parts, sorts, (rows, keys) => {
        // Identity order first, which every later stable sort preserves in ties.
        let expected = rows.toSorted((a, b) => (a.sku < b.sku ? -1 : 1));
        for (const { column: sortBy, direction } of keys.toReversed()) {
          expected = expected.toSorted((a, b) =>
            sortBy.compare(a, b, direction),
          );
        }

        expect(sortRows(rows, keys, partId).map(partId)).toEqual(
          expected.map(partId),
        );
      }),
      RUNS,
    );
  });
});
