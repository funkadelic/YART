import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_TABLE_STATE,
  PAGE_SIZE_OPTIONS,
  applyTableAction,
  effectiveSorts,
  type TableState,
} from "./tableState";
import { parseTableState, serializeTableState } from "./tableStateUrl";

// Fixed seed, so a failure names an input that can be run again and the gate
// cannot flake. Change it to search elsewhere.
const RUNS = { seed: 20260915, numRuns: 200 };

// A made-up pair of ids, because the module takes the valid ids as an argument
// precisely so it never learns what a row is.
type WidgetColumnId = "name" | "size";

const WIDGET_COLUMN_IDS: readonly WidgetColumnId[] = ["name", "size"];

/** The five query keys the module owns, and the state fields it restores. */
const OWNED_KEYS = ["q", "sort", "page", "size", "hide"];
const OWNED_FIELDS = [
  "query",
  "sortColumnId",
  "sortDirection",
  "thenSortBy",
  "page",
  "pageSize",
  "hiddenColumnIds",
];

// One key carries both halves of the sort, so a column without a direction is
// not a state the address can hold.
const sort = fc.oneof(
  fc.constant({ sortColumnId: null, sortDirection: null }),
  fc.record({
    sortColumnId: fc.constantFrom(...WIDGET_COLUMN_IDS),
    sortDirection: fc.constantFrom("asc" as const, "desc" as const),
  }),
);

// hasSorted stays at the default, because it is view state the address
// deliberately does not carry.
const state: fc.Arbitrary<TableState<WidgetColumnId>> = fc
  .record({
    sort,
    page: fc.integer({ min: 1, max: 1_000_000 }),
    pageSize: fc.constantFrom(...PAGE_SIZE_OPTIONS),
    query: fc.string(),
    // A proper subset, since hiding every column hides none.
    hidden: fc.subarray([...WIDGET_COLUMN_IDS], {
      maxLength: WIDGET_COLUMN_IDS.length - 1,
    }),
  })
  .map(({ sort: sorted, page, pageSize, query, hidden }) => ({
    ...DEFAULT_TABLE_STATE,
    ...sorted,
    page,
    pageSize,
    query,
    ...(hidden.length > 0 && { hiddenColumnIds: hidden }),
  }));

// Both shapes an address arrives in: a well-formed query naming the owned keys
// with whatever values, and a raw string that was never a query at all.
// Values drawn per key, from both sides of that key's own parser boundary and
// from free strings. Drawing them from one shared pool instead pairs the
// interesting value with the wrong key: over this seed a fractional page
// reached the page key in 0 of 200 runs, which left the parsers below asserted
// over nothing.
const PARAMETER_VALUES = {
  q: ["", "tokyo", " tokyo "],
  sort: ["name", "size", "-name", "-size", "-nope", "NAME"],
  page: ["1", "2", "1000000", "0", "-1", "1.5", "1e3"],
  size: ["10", "25", "50", "100", "7", "20"],
  hide: ["name", "size", "nope", "name,size", ""],
  dir: ["asc", "desc"],
  utm_source: ["news"],
} as const satisfies Record<string, readonly string[]>;

type ParameterKey = keyof typeof PARAMETER_VALUES;

const parameter = fc
  .constantFrom(...(Object.keys(PARAMETER_VALUES) as ParameterKey[]))
  .chain((key) =>
    fc.tuple(
      fc.constant<string>(key),
      fc.oneof(fc.constantFrom(...PARAMETER_VALUES[key]), fc.string()),
    ),
  );

const address = fc.oneof(
  fc.string(),
  fc
    .array(parameter)
    .map((pairs) => `?${new URLSearchParams(pairs).toString()}`),
);

const unownedPairs = fc.array(
  fc.tuple(
    fc.string().filter((key) => !OWNED_KEYS.includes(key)),
    fc.string(),
  ),
);

describe("the round trip", () => {
  it("reproduces a state, up to the trim the address applies to the term", () => {
    fc.assert(
      fc.property(state, (value) => {
        const restored = parseTableState(
          serializeTableState(value, ""),
          WIDGET_COLUMN_IDS,
        );

        expect({ ...DEFAULT_TABLE_STATE, ...restored }).toEqual({
          ...value,
          query: value.query.trim(),
        });
      }),
      RUNS,
    );
  });

  // Arbitrary ids draw commas, ampersands and hyphens.
  it("reproduces any hidden set over any column ids", () => {
    const chosen = fc.uniqueArray(fc.string(), { minLength: 2 }).chain((ids) =>
      fc.tuple(
        fc.constant(ids),
        fc.shuffledSubarray(ids, {
          minLength: 1,
          maxLength: ids.length - 1,
        }),
      ),
    );

    fc.assert(
      fc.property(chosen, ([ids, hidden]) => {
        const written = serializeTableState(
          { ...DEFAULT_TABLE_STATE, hiddenColumnIds: hidden },
          "",
        );
        const restored = parseTableState(written, ids);

        expect(restored.hiddenColumnIds).toEqual(
          ids.filter((id) => hidden.includes(id)),
        );
        expect(
          serializeTableState({ ...DEFAULT_TABLE_STATE, ...restored }, ""),
        ).toBe(written);
      }),
      RUNS,
    );
  });
});

describe("parseTableState", () => {
  it("reads any address as owned fields carrying values it accepts", () => {
    fc.assert(
      fc.property(address, (search) => {
        const restored = parseTableState(search, WIDGET_COLUMN_IDS);

        expect(Object.getPrototypeOf(restored)).toBe(Object.prototype);
        for (const field of Object.keys(restored)) {
          expect(OWNED_FIELDS).toContain(field);
        }

        if (restored.page !== undefined) {
          expect(Number.isInteger(restored.page)).toBe(true);
          expect(restored.page).toBeGreaterThan(0);
        }
        if (restored.pageSize !== undefined) {
          expect(PAGE_SIZE_OPTIONS).toContain(restored.pageSize);
        }
        if (restored.sortColumnId != null) {
          expect(WIDGET_COLUMN_IDS).toContain(restored.sortColumnId);
          expect(["asc", "desc"]).toContain(restored.sortDirection);
        }
        if (restored.thenSortBy !== undefined) {
          const named = [
            restored.sortColumnId,
            ...restored.thenSortBy.map(({ columnId }) => columnId),
          ];
          expect(WIDGET_COLUMN_IDS).toEqual(expect.arrayContaining(named));
          expect(new Set(named).size).toBe(named.length);
        }
        if (restored.hiddenColumnIds !== undefined) {
          const hidden = restored.hiddenColumnIds;
          expect(WIDGET_COLUMN_IDS).toEqual(
            expect.arrayContaining([...hidden]),
          );
          expect(new Set(hidden).size).toBe(hidden.length);
          expect(hidden.length).toBeLessThan(WIDGET_COLUMN_IDS.length);
        }
      }),
      RUNS,
    );
  });
});

describe("serializeTableState", () => {
  it("carries every parameter it does not own through a write, in order", () => {
    fc.assert(
      fc.property(state, unownedPairs, (value, pairs) => {
        const written = serializeTableState(
          value,
          `?${new URLSearchParams(pairs).toString()}`,
        );

        const kept = [...new URLSearchParams(written)].filter(
          ([key]) => !OWNED_KEYS.includes(key),
        );

        expect(kept).toEqual(pairs);
      }),
      RUNS,
    );
  });
});

// Lone surrogates cannot survive a URL.
const text = fc
  .string({ unit: "binary" })
  .filter((value) => !/\p{Surrogate}/u.test(value));

// Adding zero turns -0 into 0, which is what the address writes for it.
const bound = fc.option(
  fc.double({ noNaN: true, noDefaultInfinity: true }).map((value) => value + 0),
  { nil: undefined },
);

/** One column over one id, with the filter a reader could put on it. */
const filtered = (id: string) =>
  fc.oneof(
    fc.uniqueArray(text, { minLength: 1 }).map((values) => ({
      column: { id, filter: { type: "values" as const } },
      filter: { columnId: id, type: "values" as const, values },
    })),
    fc
      .tuple(bound, bound)
      .filter(([min, max]) => min !== undefined || max !== undefined)
      .map(([min, max]) => ({
        column: { id, filter: { type: "range" as const } },
        filter: { columnId: id, type: "range" as const, min, max },
      })),
  );

/** Filtered columns over unique ids, none of them lost to a repeat. */
const filterSet = fc
  .uniqueArray(text)
  .chain((ids) => fc.tuple(...ids.map(filtered)));

/** Value order is not part of the view, so it is compared sorted. */
const normalized = (filters: TableState<string>["filters"] = []) =>
  filters.map((filter) =>
    filter.type === "values"
      ? { ...filter, values: [...filter.values].sort() }
      : filter,
  );

describe("the filter round trip", () => {
  it("reproduces any filters over any column ids, at one address", () => {
    fc.assert(
      fc.property(filterSet, (set) => {
        const columns = set.map((entry) => entry.column);
        const ids = columns.map((column) => column.id);
        const filters = set.map((entry) => entry.filter);
        const write = (next: TableState<string>["filters"]) =>
          serializeTableState(
            { ...DEFAULT_TABLE_STATE, filters: next },
            "",
            columns,
          );

        const written = write(filters);
        const restored = parseTableState(written, ids, columns).filters;

        expect(normalized(restored)).toEqual(normalized(filters));
        expect(write(restored)).toBe(written);
        expect(write(filters.toReversed())).toBe(written);
        // Without the columns the keys are foreign, so they are carried whole.
        expect(serializeTableState(DEFAULT_TABLE_STATE, written)).toBe(written);
      }),
      RUNS,
    );
  });
});

// An id opening with the descending prefix can read as another id, so none does.
const sortId = text.filter((id) => !id.startsWith("-"));

/** One to three sorts over ids among others that nothing sorts by. */
const sortSet = fc
  .uniqueArray(sortId, { minLength: 1, maxLength: 5 })
  .chain((ids) =>
    fc.tuple(
      fc.constant(ids),
      fc
        .tuple(
          fc.shuffledSubarray(ids, {
            minLength: 1,
            maxLength: Math.min(3, ids.length),
          }),
          fc.array(fc.constantFrom("asc" as const, "desc" as const), {
            minLength: 3,
            maxLength: 3,
          }),
        )
        .map(([sorted, directions]) =>
          sorted.map((columnId, at) => ({
            columnId,
            direction: directions[at] ?? "asc",
          })),
        ),
    ),
  );

describe("the sort round trip", () => {
  it("reproduces any one to three sorts over any column ids, at one address", () => {
    fc.assert(
      fc.property(sortSet, ([ids, sorts]) => {
        const written = serializeTableState(
          applyTableAction(DEFAULT_TABLE_STATE, { type: "sorts", sorts }),
          "",
        );
        const restored = {
          ...DEFAULT_TABLE_STATE,
          ...parseTableState(written, ids),
        };

        expect(effectiveSorts(ids, restored)).toEqual(sorts);
        expect(serializeTableState(restored, "")).toBe(written);
      }),
      RUNS,
    );
  });
});
