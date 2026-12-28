import { describe, expect, it } from "vitest";

import {
  effectiveShares,
  keptWidths,
  resizedShares,
  validWidths,
} from "./columnWidths";

const IDS = ["sku", "qty", "total"] as const;

/** The result for a value with nothing usable in it. */
const NONE = { wide: [], narrow: [] };

describe("validWidths", () => {
  it("keeps known columns in column order, first entry per id", () => {
    const value = {
      wide: [
        { columnId: "total", share: 30 },
        { columnId: "sku", share: 100 },
        { columnId: "sku", share: 10 },
      ],
      narrow: [
        { columnId: "qty", size: 80 },
        { columnId: "sku", size: 5000 },
      ],
    };

    expect(validWidths(IDS, value)).toEqual({
      wide: [
        { columnId: "sku", share: 100 },
        { columnId: "total", share: 30 },
      ],
      narrow: [
        { columnId: "sku", size: 5000 },
        { columnId: "qty", size: 80 },
      ],
    });
  });

  it("drops an unknown id and a missing id", () => {
    const value = {
      wide: [{ columnId: "color", share: 10 }, { share: 10 }],
      narrow: [{ columnId: "color", size: 10 }, { size: 10 }],
    };

    expect(validWidths(IDS, value)).toEqual(NONE);
  });

  it.each([0, -1, 100.1, NaN, Infinity, "25", null])(
    "counts a share of %o as no share",
    (share) => {
      const value = { wide: [{ columnId: "sku", share }] };

      expect(validWidths(IDS, value)).toEqual(NONE);
    },
  );

  it.each([0, -1, NaN, Infinity, "25", null])(
    "counts a size of %o as no size",
    (size) => {
      const value = { narrow: [{ columnId: "sku", size }] };

      expect(validWidths(IDS, value)).toEqual(NONE);
    },
  );

  it.each([
    undefined,
    null,
    5,
    "x",
    [],
    { wide: "x", narrow: 5 },
    { wide: { columnId: "sku", share: 5 } },
    { wide: [null, 5, "sku", []], narrow: [undefined] },
  ])("reads %o as nothing saved", (value) => {
    expect(validWidths(IDS, value)).toEqual(NONE);
  });
});

describe("keptWidths", () => {
  it("keeps another column's usable entries after the table's own", () => {
    const value = {
      wide: [
        { columnId: "color", share: 40 },
        { columnId: "sku", share: 60 },
        { columnId: "bin", share: -1 },
      ],
      narrow: [{ columnId: "color", size: 300 }, null, { columnId: 5 }],
    };

    expect(keptWidths(IDS, value)).toEqual({
      wide: [
        { columnId: "sku", share: 60 },
        { columnId: "color", share: 40 },
      ],
      narrow: [{ columnId: "color", size: 300 }],
    });
  });

  it.each([undefined, null, "x", { wide: "x", narrow: 5 }])(
    "reads %o as nothing saved",
    (value) => {
      expect(keptWidths(IDS, value)).toEqual(NONE);
    },
  );
});

describe("effectiveShares", () => {
  it("is empty when no visible column has a share", () => {
    expect(effectiveShares(IDS, [])).toEqual([]);
    expect(effectiveShares(["qty"], [{ columnId: "sku", share: 40 }])).toEqual(
      [],
    );
  });

  it("leaves shares that add up to 100 as they are", () => {
    const shares = [
      { columnId: "sku", share: 50 },
      { columnId: "qty", share: 30 },
      { columnId: "total", share: 20 },
    ] as const;

    expect(effectiveShares(IDS, shares)).toEqual(shares);
  });

  it("gives a column without a share the average, then scales to 100", () => {
    const result = effectiveShares(IDS, [
      { columnId: "sku", share: 60 },
      { columnId: "qty", share: 20 },
    ]);

    expect(result.map((entry) => entry.columnId)).toEqual(IDS);
    expect(result.map((entry) => entry.share)).toEqual([
      50,
      expect.closeTo(100 / 6),
      expect.closeTo(100 / 3),
    ]);
  });

  it("scales the rest up when a column is hidden", () => {
    const result = effectiveShares(
      ["sku", "qty"],
      [
        { columnId: "sku", share: 45 },
        { columnId: "qty", share: 15 },
        { columnId: "total", share: 40 },
      ],
    );

    expect(result).toEqual([
      { columnId: "sku", share: 75 },
      { columnId: "qty", share: 25 },
    ]);
  });
});

describe("resizedShares", () => {
  const RESIZED = [
    { columnId: "sku", share: 10 },
    { columnId: "qty", share: 20 },
    { columnId: "total", share: 70 },
  ] as const;

  it.each([
    ["nothing stored", [], RESIZED.slice(0, 2)],
    [
      "nothing hidden",
      // Shares whose scaled sum is a rounding step off 100.
      [
        { columnId: "sku", share: 1 },
        { columnId: "qty", share: 4 },
        { columnId: "total", share: 1 },
      ],
      RESIZED,
    ],
  ])("keeps the new shares as they are with %s", (_label, stored, resized) => {
    expect(resizedShares(IDS, stored, resized)).toEqual(resized);
  });
});
