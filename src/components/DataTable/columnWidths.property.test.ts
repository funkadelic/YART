import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  effectiveShares,
  replaceEntries,
  withShare,
  type ColumnShare,
} from "./columnWidths";

// Fixed seed, so a failure names an input that can be run again and the gate
// cannot flake.
const RUNS = { seed: 20260915, numRuns: 200 };

/** Rounding room for percentages built by division. */
const SLACK = 1e-9;

/** Two to eight columns' shares, adding up to 100 as a table draws them. */
const shares = fc
  .array(fc.integer({ min: 1, max: 1000 }), { minLength: 2, maxLength: 8 })
  .map((weights) => {
    const given = weights.map((share, position) => ({
      columnId: `c${position}`,
      share,
    }));
    return effectiveShares(
      given.map(({ columnId }) => columnId),
      given,
    );
  });

/** The sum of a table's shares. */
const total = (list: readonly ColumnShare[]) =>
  list.reduce((sum, { share }) => sum + share, 0);

describe("column width rules", () => {
  it("draws shares adding up to 100", () => {
    fc.assert(
      fc.property(shares, (list) => {
        expect(total(list)).toBeCloseTo(100, 6);
      }),
      RUNS,
    );
  });

  it("trades between two columns, keeping the total and the stop", () => {
    fc.assert(
      fc.property(
        shares,
        fc.nat(),
        fc.double({ min: -50, max: 150, noNaN: true }),
        fc.double({ min: 0.1, max: 40, noNaN: true }),
        (list, pick, wanted, minimum) => {
          const next = withShare(list, pick % list.length, wanted, minimum);
          const moved = next.filter(
            ({ share }, position) => share !== list[position]!.share,
          );

          expect(total(next)).toBeCloseTo(100, 6);
          expect(moved.length).toBeLessThanOrEqual(2);
          next.forEach(({ share }, position) => {
            const floor = Math.min(list[position]!.share, minimum);
            expect(share).toBeGreaterThanOrEqual(floor - SLACK);
          });
        },
      ),
      RUNS,
    );
  });

  it("leaves one entry per column", () => {
    const entries = fc.uniqueArray(
      fc.record({
        columnId: fc.constantFrom("a", "b", "c", "d"),
        size: fc.integer({ min: 1, max: 500 }),
      }),
      { selector: ({ columnId }) => columnId },
    );

    fc.assert(
      fc.property(entries, entries, (list, next) => {
        const merged = replaceEntries(list, next);
        const ids = merged.map(({ columnId }) => columnId);

        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(ids)).toEqual(
          new Set([...list, ...next].map(({ columnId }) => columnId)),
        );
        expect(merged).toEqual(expect.arrayContaining([...next]));
      }),
      RUNS,
    );
  });
});
