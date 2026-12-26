import { describe, expect, it } from "vitest";

import {
  DEFAULT_TABLE_STATE,
  type TableState,
  type SortDirection,
} from "./tableState";
import { parseTableState, serializeTableState } from "./tableStateUrl";

// A made-up pair of ids, because the module takes the valid ids as an argument
// precisely so it never learns what a row is. Borrowing a real column id here
// would quietly suggest otherwise.
type WidgetColumnId = "name" | "size";

const WIDGET_COLUMN_IDS: readonly WidgetColumnId[] = ["name", "size"];

const stateWith = (
  fields: Partial<TableState<WidgetColumnId>>,
): TableState<WidgetColumnId> => ({ ...DEFAULT_TABLE_STATE, ...fields });

// Every value here has to be rejected without a corrected one taking its place,
// because an omitted field leaves the caller's spread over the defaults as the
// only fallback anywhere in the round trip.
const REJECTED_PAGES: ReadonlyArray<readonly [string, string]> = [
  ["a word", "?page=abc"],
  ["zero", "?page=0"],
  ["a position below the first page", "?page=-1"],
  ["a fraction", "?page=1.5"],
  ["a key with no value", "?page="],
  ["an infinity", "?page=Infinity"],
  ["a number carrying trailing text", "?page=5abc"],
];

// A signed token that does not name a column of the supplied set, which is the
// only rule the sort parameter has. There is no separate direction to reject,
// because the direction cannot be stated without a column to attach it to.
const REJECTED_SORTS: ReadonlyArray<readonly [string, string]> = [
  ["a column that does not exist", "?sort=nope"],
  ["a prototype member's name", "?sort=__proto__"],
  ["a key with no value", "?sort="],
  ["a direction with no column", "?sort=-"],
  ["a shouted id, since membership compares exactly", "?sort=NAME"],
  // The tail names a real column and the first character is not the descending
  // prefix, so a parser that sliced unconditionally would read a descending
  // sort out of a token the address never meant as one.
  ["a column name behind a character that is not the prefix", "?sort=Xname"],
];

// Everything outside the offered list, because the table's own select cannot
// represent a size that is not one of its options.
const REJECTED_SIZES: ReadonlyArray<readonly [string, string]> = [
  ["a size the table does not offer", "?size=7"],
  ["a word", "?size=abc"],
  ["an enormous value in exponent notation", "?size=1e9"],
  ["a key with no value", "?size="],
];

describe("parseTableState", () => {
  it("reads a page position out of the query", () => {
    expect(parseTableState("?page=3", WIDGET_COLUMN_IDS)).toEqual({ page: 3 });
  });

  it("reads an empty query as no restored fields at all", () => {
    expect(parseTableState("", WIDGET_COLUMN_IDS)).toEqual({});
  });

  it("reads a search term out of the query", () => {
    expect(parseTableState("?q=tokyo", WIDGET_COLUMN_IDS)).toEqual({
      query: "tokyo",
    });
  });

  // The term is the one owned key with no rule to fail, so a stated empty term
  // is read and not rejected. It happens to be the default, so the view a
  // reader sees is the same either way.
  it("reads a stated empty term as the empty term, which is also the default", () => {
    const restored = parseTableState("?q=", WIDGET_COLUMN_IDS);

    expect(restored).toEqual({ query: "" });
    expect({ ...DEFAULT_TABLE_STATE, ...restored }).toEqual(
      DEFAULT_TABLE_STATE,
    );
  });

  // Both spellings of a space are what the query serializer produces and
  // accepts, and getting either of them wrong is the reason nothing here is
  // hand rolled.
  it("reads either spelling of a space in a term as one space", () => {
    expect(parseTableState("?q=new%20york", WIDGET_COLUMN_IDS)).toEqual({
      query: "new york",
    });
    expect(parseTableState("?q=new+york", WIDGET_COLUMN_IDS)).toEqual({
      query: "new york",
    });
  });

  it("reads a term with edge whitespace as the trimmed term", () => {
    expect(parseTableState("?q=%20tokyo%20", WIDGET_COLUMN_IDS)).toEqual({
      query: "tokyo",
    });
  });

  it("reads a term carrying the query string's own punctuation back intact", () => {
    expect(parseTableState("?q=a%26b%3Dc%23d", WIDGET_COLUMN_IDS)).toEqual({
      query: "a&b=c#d",
    });
  });

  for (const [label, search] of REJECTED_PAGES) {
    it(`leaves the page out for ${label}`, () => {
      expect(parseTableState(search, WIDGET_COLUMN_IDS)).toEqual({});
    });
  }

  it("accepts a position far past any page that could exist", () => {
    expect(parseTableState("?page=1e9", WIDGET_COLUMN_IDS)).toEqual({
      page: 1000000000,
    });
  });

  it("compares keys case sensitively, so a shouted key is an unknown one", () => {
    expect(parseTableState("?PAGE=3", WIDGET_COLUMN_IDS)).toEqual({});
  });

  it("builds a plain object even when a parameter is named after a prototype member", () => {
    const restored = parseTableState("?__proto__=x&page=2", WIDGET_COLUMN_IDS);

    expect(Object.getPrototypeOf(restored)).toBe(Object.prototype);
    expect(restored).toEqual({ page: 2 });
  });

  it("reads a bare column id as that column ascending", () => {
    expect(parseTableState("?sort=name", WIDGET_COLUMN_IDS)).toEqual({
      sortColumnId: "name",
      sortDirection: "asc",
    });
  });

  it("reads a signed column id as that column descending", () => {
    expect(parseTableState("?sort=-name", WIDGET_COLUMN_IDS)).toEqual({
      sortColumnId: "name",
      sortDirection: "desc",
    });
  });

  for (const [label, search] of REJECTED_SORTS) {
    it(`leaves the table unsorted for ${label}`, () => {
      expect(parseTableState(search, WIDGET_COLUMN_IDS)).toEqual({});
    });
  }

  it("reads an offered page size out of the query", () => {
    expect(parseTableState("?size=25", WIDGET_COLUMN_IDS)).toEqual({
      pageSize: 25,
    });
  });

  for (const [label, search] of REJECTED_SIZES) {
    it(`leaves the page size out for ${label}`, () => {
      expect(parseTableState(search, WIDGET_COLUMN_IDS)).toEqual({});
    });
  }

  it("reads the same state whichever order the parameters arrive in", () => {
    expect(
      parseTableState("?size=25&sort=-size&page=3", WIDGET_COLUMN_IDS),
    ).toEqual(parseTableState("?page=3&size=25&sort=-size", WIDGET_COLUMN_IDS));
  });

  it("takes the first occurrence of a repeated key", () => {
    expect(parseTableState("?page=2&page=5", WIDGET_COLUMN_IDS)).toEqual({
      page: 2,
    });
  });

  // The whole hostile query at once, which is the point of the total parse.
  // Every parameter fails on its own terms and none of them takes any other one
  // down with it, so the reader gets the default view and not a broken one.
  it("falls back on every parameter of a hostile query at once, and builds a plain object doing it", () => {
    const restored = parseTableState(
      "?page=abc&size=1e9&sort=__proto__&dir=sideways",
      WIDGET_COLUMN_IDS,
    );

    expect(restored).toEqual({});
    expect(Object.getPrototypeOf(restored)).toBe(Object.prototype);
  });
});

describe("serializeTableState", () => {
  it("writes nothing at all for a table sitting at every default", () => {
    expect(serializeTableState(DEFAULT_TABLE_STATE, "")).toBe("");
  });

  it("writes the page position when it is not the default", () => {
    expect(serializeTableState(stateWith({ page: 4 }), "")).toBe("?page=4");
  });

  it("drops a default the incoming query stated out loud", () => {
    expect(serializeTableState(stateWith({ page: 1 }), "?page=9")).toBe("");
  });

  it("keeps a parameter it does not own, after the ones it does", () => {
    expect(serializeTableState(stateWith({ page: 2 }), "?utm_source=x")).toBe(
      "?page=2&utm_source=x",
    );
  });

  it("writes the same string twice for the same state", () => {
    const state = stateWith({ page: 7 });

    expect(serializeTableState(state, "?utm_source=x")).toBe(
      serializeTableState(state, "?utm_source=x"),
    );
  });

  it("writes an ascending sort as the bare column id", () => {
    expect(
      serializeTableState(
        stateWith({ sortColumnId: "name", sortDirection: "asc" }),
        "",
      ),
    ).toBe("?sort=name");
  });

  it("writes a descending sort as the signed column id", () => {
    expect(
      serializeTableState(
        stateWith({ sortColumnId: "name", sortDirection: "desc" }),
        "",
      ),
    ).toBe("?sort=-name");
  });

  it("writes an offered page size when it is not the default", () => {
    expect(serializeTableState(stateWith({ pageSize: 50 }), "")).toBe(
      "?size=50",
    );
  });

  it("writes nothing at all for an empty term, which is what an empty box means", () => {
    expect(serializeTableState(stateWith({ query: "" }), "")).toBe("");
  });

  it("writes a term carrying a space so that it reads back as one space", () => {
    const written = serializeTableState(stateWith({ query: "new york" }), "");

    expect(parseTableState(written, WIDGET_COLUMN_IDS)).toEqual({
      query: "new york",
    });
  });

  it("writes a term carrying the query string's own punctuation so that it reads back intact", () => {
    const written = serializeTableState(stateWith({ query: "a&b=c#d" }), "");

    expect(written).toBe("?q=a%26b%3Dc%23d");
    expect(parseTableState(written, WIDGET_COLUMN_IDS)).toEqual({
      query: "a&b=c#d",
    });
  });

  // Canonical order is q, sort, page, size, which makes two
  // equivalent views produce one string. An order that followed the incoming
  // query would make the output a function of the input and there would be no
  // canonical form to compare against.
  it("writes the owned keys in the canonical order whatever order they arrived in", () => {
    expect(
      serializeTableState(
        stateWith({
          query: "tokyo",
          sortColumnId: "name",
          sortDirection: "desc",
          page: 3,
          pageSize: 25,
        }),
        "?size=100&page=9&sort=size&q=kyoto",
      ),
    ).toBe("?q=tokyo&sort=-name&page=3&size=25");
  });

  it("keeps the parameters it does not own after the ones it does, in the order they arrived", () => {
    expect(
      serializeTableState(
        stateWith({ page: 3 }),
        "?utm_source=x&dir=sideways&page=9",
      ),
    ).toBe("?page=3&utm_source=x&dir=sideways");
  });

  // Under one signed sort token there is no direction key to own, so
  // `dir=sideways` is an unknown parameter and not an invalid one. Its survival
  // is the preservation rule working, not a validation miss.
  it("preserves the unrecognized direction key from the hostile query", () => {
    expect(
      serializeTableState(
        stateWith({ page: 2 }),
        "?page=abc&size=1e9&sort=__proto__&dir=sideways",
      ),
    ).toBe("?page=2&dir=sideways");
  });

  it("keeps both occurrences of a repeated key it does not own", () => {
    expect(serializeTableState(DEFAULT_TABLE_STATE, "?a=1&a=2")).toBe(
      "?a=1&a=2",
    );
  });

  // The search trims before it matches, so a term carrying edge whitespace
  // selects the same rows as one without. Writing it verbatim would give one
  // view two addresses that never converge, which is the claim the canonical
  // form is supposed to make good on.
  it("writes a term carrying edge whitespace as the same address as one without", () => {
    const padded = serializeTableState(stateWith({ query: " tokyo " }), "");

    expect(padded).toBe("?q=tokyo");
    expect(padded).toBe(serializeTableState(stateWith({ query: "tokyo" }), ""));
  });

  it("writes nothing for a term that is only whitespace", () => {
    expect(serializeTableState(stateWith({ query: "   " }), "?q=old")).toBe("");
  });

  // The serializer reads the state and never writes it.
  it("leaves the state's own term untouched", () => {
    const state = stateWith({ query: " tokyo " });

    serializeTableState(state, "");

    expect(state.query).toBe(" tokyo ");
  });

  it("writes nothing for a sort left at the default", () => {
    expect(serializeTableState(stateWith({ page: 2 }), "?sort=name")).toBe(
      "?page=2",
    );
  });

  it("writes nothing for a page size left at the default", () => {
    expect(serializeTableState(stateWith({ page: 2 }), "?size=10")).toBe(
      "?page=2",
    );
  });
});

// The property that makes a link shareable at all: what the address says and
// what the table shows are the same thing, in both directions.
describe("the round trip", () => {
  const ROUND_TRIPPED: ReadonlyArray<
    readonly [string, Partial<TableState<WidgetColumnId>>]
  > = [
    ["a table at every default", {}],
    ["a page position alone", { page: 4 }],
    ["an ascending sort", { sortColumnId: "size", sortDirection: "asc" }],
    ["a descending sort", { sortColumnId: "name", sortDirection: "desc" }],
    ["a page size alone", { pageSize: 100 }],
    ["a search term alone", { query: "tokyo" }],
    ["a term carrying a space", { query: "new york" }],
    [
      "a term carrying the query string's own punctuation",
      { query: "a&b=c#d" },
    ],
    [
      "all four at once",
      {
        query: "tokyo",
        sortColumnId: "size",
        sortDirection: "desc",
        page: 6,
        pageSize: 25,
      },
    ],
  ];

  for (const [label, fields] of ROUND_TRIPPED) {
    it(`reproduces ${label}`, () => {
      const state = stateWith(fields);

      const restored = parseTableState(
        serializeTableState(state, ""),
        WIDGET_COLUMN_IDS,
      );

      expect({ ...DEFAULT_TABLE_STATE, ...restored }).toEqual(state);
    });
  }
});

// The column builder takes any string as an accessor id and constrains it in no
// way, so an id beginning with the descending prefix is representable today.
// Stripping the prefix before the lookup made such an id unreachable ascending
// and asymmetric descending: one direction survived the round trip and the
// other was silently dropped.
describe("the round trip for a column id that begins with the prefix", () => {
  type PrefixedColumnId = "-rank" | "name";

  const PREFIXED_COLUMN_IDS: readonly PrefixedColumnId[] = ["-rank", "name"];

  const DIRECTIONS: ReadonlyArray<readonly [SortDirection, string]> = [
    ["asc", "?sort=-rank"],
    ["desc", "?sort=--rank"],
  ];

  for (const [direction, expected] of DIRECTIONS) {
    it(`reproduces a ${direction} sort on it`, () => {
      const state: TableState<PrefixedColumnId> = {
        ...DEFAULT_TABLE_STATE,
        sortColumnId: "-rank",
        sortDirection: direction,
      };

      const written = serializeTableState(state, "");
      expect(written).toBe(expected);

      expect({
        ...DEFAULT_TABLE_STATE,
        ...parseTableState(written, PREFIXED_COLUMN_IDS),
      }).toEqual(state);
    });
  }

  // The exact match is tried first, so an id that exists as written wins over
  // the id the prefix would produce from it. Nothing else could, since one
  // token carrying both the column and the direction cannot tell the two apart.
  it("reads a token naming a real id as that id rather than as a sign on another", () => {
    expect(parseTableState("?sort=-rank", PREFIXED_COLUMN_IDS)).toEqual({
      sortColumnId: "-rank",
      sortDirection: "asc",
    });
  });
});

describe("parseTableState: hidden columns", () => {
  it("reads a hidden column", () => {
    expect(parseTableState("?hide=size", WIDGET_COLUMN_IDS)).toEqual({
      hiddenColumnIds: ["size"],
    });
  });

  it("drops unknown and repeated ids", () => {
    expect(
      parseTableState("?hide=nope&hide=size&hide=size", WIDGET_COLUMN_IDS),
    ).toEqual({ hiddenColumnIds: ["size"] });
  });

  it.each([
    ["unknown ids only", "?hide=nope&hide=other"],
    ["an empty value", "?hide="],
    ["every column", "?hide=size&hide=name"],
  ])("leaves the field out for %s", (_label, search) => {
    expect(parseTableState(search, WIDGET_COLUMN_IDS)).toEqual({});
  });
});

describe("serializeTableState: hidden columns", () => {
  it("writes one pair per id, after size and before unowned parameters", () => {
    expect(
      serializeTableState(
        stateWith({ pageSize: 25, hiddenColumnIds: ["size", "name"] }),
        "?utm_source=news&hide=old",
      ),
    ).toBe("?size=25&hide=name&hide=size&utm_source=news");
  });

  it("writes one address for either order", () => {
    for (const hiddenColumnIds of [
      ["name", "size", "name"],
      ["size", "name"],
    ] as const) {
      expect(serializeTableState(stateWith({ hiddenColumnIds }), "")).toBe(
        "?hide=name&hide=size",
      );
    }
  });

  it.each([
    ["an absent list", undefined],
    ["an empty list", []],
  ])("writes nothing for %s", (_label, hiddenColumnIds) => {
    expect(
      serializeTableState(stateWith({ hiddenColumnIds }), "?hide=size"),
    ).toBe("");
  });
});

/** A value list column, a range column and one with no filter. */
const FILTER_COLUMNS = [
  { id: "name", filter: { type: "values" } },
  { id: "size", filter: { type: "range" } },
  { id: "note" },
] as const;

/** The id union of those columns. */
type FilterId = (typeof FILTER_COLUMNS)[number]["id"];

const FILTER_IDS: readonly FilterId[] = ["name", "size", "note"];

/** The filters an address gives a caller that passes its columns. */
const parseFiltered = (search: string) =>
  parseTableState(search, FILTER_IDS, FILTER_COLUMNS).filters;

/** The address for these filters, written over an existing query. */
const writeFiltered = (filters: TableState<FilterId>["filters"], search = "") =>
  serializeTableState<FilterId>(
    { ...DEFAULT_TABLE_STATE, filters },
    search,
    FILTER_COLUMNS,
  );

describe("filters in the address, without the columns", () => {
  it("reads no filter and carries the parameter through a write", () => {
    expect(parseTableState("?filter.size=min.1", WIDGET_COLUMN_IDS)).toEqual(
      {},
    );
    expect(
      serializeTableState(
        stateWith({ filters: [{ columnId: "size", type: "range", min: 9 }] }),
        "?filter.size=min.1",
      ),
    ).toBe("?filter.size=min.1");
  });
});

describe("filters in the address, with the columns", () => {
  it("reads values and bounds", () => {
    expect(
      parseFiltered(
        "?filter.size=max.5&filter.name=b&filter.name=a&filter.name=b&filter.size=min.-1.5",
      ),
    ).toEqual([
      { columnId: "name", type: "values", values: ["b", "a"] },
      { columnId: "size", type: "range", min: -1.5, max: 5 },
    ]);
  });

  it("reads an empty value as the blank one", () => {
    expect(parseFiltered("?filter.name=")).toEqual([
      { columnId: "name", type: "values", values: [""] },
    ]);
  });

  it.each([
    "?filter.nope=a",
    "?filter.note=a",
    "?filter.size=min.x",
    "?filter.size=min.",
    "?filter.size=min.%20",
    "?filter.size=min.Infinity",
    "?filter.size=5",
  ])("leaves out %s", (search) => {
    expect(parseFiltered(search)).toBeUndefined();
  });

  it("keeps the good bound beside a bad one, and reads a repeat as its first", () => {
    expect(
      parseFiltered("?filter.size=min.x&filter.size=max.7&filter.size=max.9"),
    ).toEqual([{ columnId: "size", type: "range", max: 7 }]);
  });

  it("writes nothing for no filters", () => {
    expect(writeFiltered(undefined)).toBe("");
    expect(writeFiltered([])).toBe("");
  });

  it("writes one address whatever order the filters or values are in", () => {
    const name = (values: string[]) =>
      ({ columnId: "name", type: "values", values }) as const;
    const size = {
      columnId: "size",
      type: "range",
      min: 1,
      max: 2,
    } as const;
    const address =
      "?filter.name=a&filter.name=b&filter.size=min.1&filter.size=max.2";

    expect(writeFiltered([name(["a", "b"]), size])).toBe(address);
    expect(writeFiltered([size, name(["b", "a", "b"])])).toBe(address);
  });

  it("removes a stale filter key, keeps a foreign one, and omits an undeclared filter", () => {
    expect(
      writeFiltered(
        [{ columnId: "note", type: "values", values: ["a"] }],
        "?filter.nope=1&utm_source=x&filter.name=old",
      ),
    ).toBe("?utm_source=x");
  });
});

describe("several sorts in the address", () => {
  const ids = ["name", "size", "-odd", "extra"] as const;
  const stateOf = (search: string) => parseTableState(search, ids);
  const write = (state: Partial<TableState<(typeof ids)[number]>>) =>
    serializeTableState({ ...DEFAULT_TABLE_STATE, ...state }, "");

  it("reads a repeated sort key in order", () => {
    expect(stateOf("?sort=size&sort=-name")).toEqual({
      sortColumnId: "size",
      sortDirection: "asc",
      thenSortBy: [{ columnId: "name", direction: "desc" }],
    });
  });

  it("drops invalid tokens and repeats, then keeps three", () => {
    expect(
      stateOf(
        "?sort=nope&sort=-size&sort=&sort=size&sort=--odd&sort=name&sort=extra",
      ),
    ).toEqual({
      sortColumnId: "size",
      sortDirection: "desc",
      thenSortBy: [
        { columnId: "-odd", direction: "desc" },
        { columnId: "name", direction: "asc" },
      ],
    });
  });

  it("leaves a single sort with no list", () => {
    expect(stateOf("?sort=name&sort=name&sort=nope")).toStrictEqual({
      sortColumnId: "name",
      sortDirection: "asc",
    });
  });

  it("writes one key per sort, first to last", () => {
    expect(
      write({
        sortColumnId: "size",
        sortDirection: "asc",
        thenSortBy: [
          { columnId: "name", direction: "desc" },
          { columnId: "extra", direction: "asc" },
        ],
      }),
    ).toBe("?sort=size&sort=-name&sort=extra");
  });

  it("writes each column once, at most three", () => {
    const asc = (columnId: (typeof ids)[number]) => ({
      columnId,
      direction: "asc" as const,
    });

    expect(
      write({
        sortColumnId: "size",
        sortDirection: "desc",
        thenSortBy: ["size", "name", "name", "extra", "-odd"].map((id) =>
          asc(id as (typeof ids)[number]),
        ),
      }),
    ).toBe("?sort=-size&sort=name&sort=extra");
  });

  it("writes nothing for later sorts while nothing sorts first", () => {
    const thenSortBy = [{ columnId: "name", direction: "asc" }] as const;

    expect(write({ thenSortBy })).toBe("");
    expect(write({ sortColumnId: "size", thenSortBy })).toBe("?sort=size");
  });
});
