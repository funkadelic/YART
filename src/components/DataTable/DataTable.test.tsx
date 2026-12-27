import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createPortal } from "react-dom";
import { renderToString } from "react-dom/server";
import { describe, it, expect, vi } from "vitest";

import { NARROW_QUERY } from "../../hooks/useNarrowLayout";
import { collatorFor } from "../../i18n/format";
import { mediaListenerCount, setNarrow } from "../../test/matchMediaStub";
import { resize } from "../../test/resizeObserverStub";
import { columns } from "./column";
import type { ColumnWidths } from "./columnWidths";
import { DataTable, type DataTableLabels } from "./DataTable";
import styles from "./DataTable.module.scss";
import { DEFAULT_TABLE_STATE, type ColumnSort } from "./tableState";

/** A row type the application never has, so the table is tested on its own. */
interface Part {
  sku: string;
  qty: number;
}

const builder = columns<Part>(collatorFor("en-US"));

/** Two columns, one of them numeric. */
const PART_COLUMNS = [
  builder.key("sku", { label: "SKU" }),
  builder.key("qty", { label: "Quantity", numeric: true }),
];

/** Keys a part by its stock number. */
const partId = (part: Part) => part.sku;

const labels: DataTableLabels = {
  loading: "Loading parts...",
  empty: "No parts found",
  emptyAnnouncement: "No parts found for that search",
  results: (shown, total) => `Showing ${shown} parts out of ${total}`,
  caption: (total, sortSummary) => `Parts, ${total} entries, ${sortSummary}`,
  error: (message) => `Error: ${message}`,
  retry: "Try again",
  sortedAnnouncement: (column, direction) => `Sorted by ${column} ${direction}`,
  sortClearedAnnouncement: "Sort cleared",
  unsorted: "unsorted",
  sortSummary: (column, direction) => `sorted by ${column} ${direction}`,
  pagination: {
    pageSize: "Per page:",
    navigation: "Pagination",
    firstPage: "Go to first page",
    previousPage: "Go to previous page",
    nextPage: "Go to next page",
    lastPage: "Go to last page",
    pageStatus: (page, totalPages) => `Page ${page} of ${totalPages}`,
  },
};

/** The props every case shares; each case supplies the request state. */
const baseProps = {
  rows: [] as readonly Part[],
  columns: PART_COLUMNS,
  getRowId: partId,
  state: DEFAULT_TABLE_STATE,
  onSortChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  labels,
};

describe("DataTable", () => {
  it("does not claim an empty search before the first request starts", () => {
    // A container's first paint, before its effect raises the loading flag.
    // Nothing has been searched for, so the empty copy would be a false claim.
    render(
      <DataTable
        {...baseProps}
        loading={false}
        datasetReady={false}
        errorMessage={null}
      />,
    );

    expect(screen.getByText("Loading parts...")).toBeInTheDocument();
    expect(screen.queryByText("No parts found")).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(
      "No parts found for that search",
    );
  });

  it("offers no retry control when no handler is given", () => {
    render(
      <DataTable
        {...baseProps}
        loading={false}
        datasetReady={false}
        errorMessage="The part data could not be downloaded."
      />,
    );

    expect(
      screen.getByText("Error: The part data could not be downloaded."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });

  it("is a named tab stop only while the table scrolls sideways", () => {
    render(
      <DataTable
        {...baseProps}
        rows={[{ sku: "A-1", qty: 3 }]}
        loading={false}
        datasetReady
        errorMessage={null}
      />,
    );
    const table = screen.getByRole("table");
    const scroller = table.parentElement!;
    scroller.style.overflowX = "auto";
    const setScrollWidth = (value: number) => {
      Object.defineProperty(scroller, "scrollWidth", {
        value,
        configurable: true,
      });
      Object.defineProperty(scroller, "clientWidth", {
        value: 400,
        configurable: true,
      });
      resize(table);
    };

    setScrollWidth(900);
    const region = screen.getByRole("region", {
      name: "Parts, 1 entries, unsorted",
    });
    expect(region).toBe(scroller);
    expect(region).toHaveAttribute("tabindex", "0");

    setScrollWidth(400);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(scroller).not.toHaveAttribute("tabindex");
  });

  it("reports each settled sort once, even through an inline callback", () => {
    const settled =
      vi.fn<
        (
          columnId: string | null,
          direction: string | null,
          thenSortBy?: readonly ColumnSort<string>[],
        ) => void
      >();
    const props = {
      ...baseProps,
      loading: false,
      datasetReady: true,
      errorMessage: null,
    };
    const { rerender } = render(
      <DataTable {...props} onSortSettled={(...args) => settled(...args)} />,
    );

    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenLastCalledWith(null, null, undefined);

    // A new callback identity and a page change are not a new sort.
    rerender(
      <DataTable
        {...props}
        state={{ ...DEFAULT_TABLE_STATE, page: 2 }}
        onSortSettled={(...args) => settled(...args)}
      />,
    );
    expect(settled).toHaveBeenCalledTimes(1);

    rerender(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
        }}
        onSortSettled={(...args) => settled(...args)}
      />,
    );
    expect(settled).toHaveBeenCalledTimes(2);
    expect(settled).toHaveBeenLastCalledWith("qty", "asc", undefined);

    // A later sort alone is a new sort.
    const thenSortBy = [{ columnId: "sku", direction: "desc" }] as const;
    rerender(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
          thenSortBy,
        }}
        onSortSettled={(...args) => settled(...args)}
      />,
    );
    expect(settled).toHaveBeenCalledTimes(3);
    expect(settled).toHaveBeenLastCalledWith("qty", "asc", thenSortBy);

    // The same list built again, as a caller reading the address does.
    rerender(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
          thenSortBy: [{ columnId: "sku", direction: "desc" }],
        }}
        onSortSettled={(...args) => settled(...args)}
      />,
    );
    expect(settled).toHaveBeenCalledTimes(3);
  });

  it("orders by the first sort alone, having no way to show the rest", () => {
    render(
      <DataTable
        {...baseProps}
        rows={[
          { sku: "a", qty: 2 },
          { sku: "b", qty: 2 },
          { sku: "c", qty: 1 },
        ]}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
          thenSortBy: [{ columnId: "sku", direction: "desc" }],
        }}
        loading={false}
        datasetReady={true}
        errorMessage={null}
      />,
    );

    expect(
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual(["c1", "a2", "b2"]);
  });
});

/** Three columns, so hiding the middle one leaves a gap in the positions. */
const WIDE_COLUMNS = [
  ...PART_COLUMNS,
  builder.accessor("total", (part) => part.qty * 10, {
    label: "Total",
    numeric: true,
  }),
];

/** Given in an order no sort produces. */
const PARTS: readonly Part[] = [
  { sku: "b", qty: 2 },
  { sku: "a", qty: 3 },
  { sku: "c", qty: 1 },
];

describe("DataTable with hidden columns", () => {
  const props = {
    ...baseProps,
    columns: WIDE_COLUMNS,
    rows: PARTS,
    loading: false,
    datasetReady: true,
    errorMessage: null,
  };

  /** The rendered header texts, in order. */
  const headers = () =>
    screen.getAllByRole("columnheader").map((cell) => cell.textContent);

  it("drops the header and cells, and says where the rest sit", () => {
    render(
      <DataTable
        {...props}
        state={{ ...DEFAULT_TABLE_STATE, hiddenColumnIds: ["qty"] }}
      />,
    );

    expect(headers()).toEqual(["SKU", "Total"]);
    expect(screen.getByRole("table")).toHaveAttribute("aria-colcount", "3");
    for (const row of screen.getAllByRole("row")) {
      expect(
        [...row.children].map((cell) => cell.getAttribute("aria-colindex")),
      ).toEqual(["1", "3"]);
    }
  });

  it("sets neither column attribute while nothing is hidden", () => {
    const { container } = render(<DataTable {...props} />);

    expect(container.querySelector("[aria-colcount]")).toBeNull();
    expect(container.querySelector("[aria-colindex]")).toBeNull();
  });

  it("keeps a sort on a hidden column applied and named", () => {
    render(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
          hiddenColumnIds: ["qty"],
        }}
      />,
    );

    expect(headers()).toEqual(["SKU", "Total"]);
    expect(
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.firstElementChild?.textContent),
    ).toEqual(["c", "b", "a"]);
    expect(screen.getByRole("table")).toHaveAccessibleName(
      "Parts, 3 entries, sorted by Quantity asc",
    );
  });

  it("shows every column for a state that names them all", () => {
    render(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          hiddenColumnIds: ["sku", "qty", "total"],
        }}
      />,
    );

    expect(headers()).toEqual(["SKU", "Quantity", "Total"]);
  });
});

describe("DataTable pinned column", () => {
  const props = {
    ...baseProps,
    columns: WIDE_COLUMNS,
    rows: PARTS,
    loading: false,
    datasetReady: true,
    errorMessage: null,
  };

  /** The text of each cell marked as pinned. */
  const pinned = () =>
    [...document.querySelectorAll(`.${styles.pinned}`)].map(
      (cell) => cell.textContent,
    );

  /** The element that scrolls the table. */
  const scroller = () => screen.getByRole("table").parentElement!;

  it("pins nothing unless asked", () => {
    render(<DataTable {...props} />);

    expect(pinned()).toEqual([]);
    expect(scroller()).not.toHaveClass(styles.pinning!);
    expect(screen.getAllByRole("columnheader")[0]).not.toHaveAttribute("class");
    expect(screen.getAllByRole("cell")[0]).not.toHaveAttribute("class");
  });

  it("marks the header and cells of the first visible column", () => {
    render(<DataTable {...props} pinFirstColumn />);

    expect(pinned()).toEqual(["SKU", "b", "a", "c"]);
    expect(scroller()).toHaveClass(styles.pinning!);
  });

  it("pins the next column when the first is hidden", () => {
    render(
      <DataTable
        {...props}
        pinFirstColumn
        state={{ ...DEFAULT_TABLE_STATE, hiddenColumnIds: ["sku"] }}
      />,
    );

    expect(pinned()).toEqual(["Quantity", "2", "3", "1"]);
    // A numeric column keeps its own class beside the pin.
    expect(screen.getAllByRole("columnheader")[0]).toHaveClass(
      styles.numeric!,
      styles.pinned!,
    );
  });

  /** Fakes an element's box, since jsdom has no layout. */
  const place = (element: Element, left: number, right: number) => {
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
      left,
      right,
      width: right - left,
    } as DOMRect);
  };

  /** Focuses a control laid out against a pinned header, from a scroll of 50. */
  const focusAt = (
    name: string,
    pin: readonly [number, number],
    box: readonly [number, number],
    direction = "ltr",
  ) => {
    const table = screen.getByRole("table");
    table.style.direction = direction;
    const header = screen.getAllByRole("columnheader")[0]!;
    const button = screen.getByRole("button", { name });
    place(header, ...pin);
    if (name !== "SKU") place(button, ...box);
    Object.defineProperty(scroller(), "scrollLeft", {
      value: 50,
      writable: true,
    });
    button.focus();
    return scroller().scrollLeft;
  };

  it("scrolls a focused control out from under the pinned cell", () => {
    render(<DataTable {...props} pinFirstColumn />);

    // Eight pixels covered, and four more for the ring.
    expect(focusAt("Quantity", [0, 100], [92, 150])).toBe(38);
  });

  it("scrolls the other way reading right to left", () => {
    render(<DataTable {...props} pinFirstColumn />);

    expect(focusAt("Quantity", [200, 300], [150, 208], "rtl")).toBe(62);
  });

  it("tells the engine's own focus scroll about the pinned cell until focus leaves", () => {
    render(<DataTable {...props} pinFirstColumn />);

    focusAt("Quantity", [0, 100], [100, 150]);

    // The header's width and four more for the ring.
    expect(scroller().style.scrollPaddingInlineStart).toBe("104px");
    act(() => {
      screen.getByRole("button", { name: "SKU" }).focus();
    });
    expect(scroller().style.scrollPaddingInlineStart).toBe("");
  });

  // Firefox and WebKit send no blur when a focused control is removed.
  it("takes the pinned cell's room back at the next key press, without a blur", () => {
    render(<DataTable {...props} pinFirstColumn />);

    focusAt("Quantity", [0, 100], [100, 150]);
    expect(scroller().style.scrollPaddingInlineStart).toBe("104px");
    fireEvent.keyDown(document.body, { key: "Tab" });

    expect(scroller().style.scrollPaddingInlineStart).toBe("");
  });

  it("leaves a control already clear of the pinned cell", () => {
    render(<DataTable {...props} pinFirstColumn />);

    expect(focusAt("Quantity", [0, 100], [100, 150])).toBe(50);
  });

  it("leaves a control inside the pinned column", () => {
    render(<DataTable {...props} pinFirstColumn />);

    expect(focusAt("SKU", [0, 100], [0, 0])).toBe(50);
  });

  it("leaves a control the engine would not ring, or one being pressed", () => {
    render(<DataTable {...props} pinFirstColumn />);
    const button = screen.getByRole("button", { name: "Quantity" });
    const real = button.matches.bind(button);
    const asked: string[] = [];
    button.matches = ((selector: string) => {
      asked.push(selector);
      return selector !== ":focus-visible:not(:active)" && real(selector);
    }) as typeof button.matches;

    expect(focusAt("Quantity", [0, 100], [92, 150])).toBe(50);
    expect(asked).toContain(":focus-visible:not(:active)");
  });

  it("leaves a control a cell portaled out of the table", () => {
    const portaled = columns<Part>(collatorFor("en-US")).key("sku", {
      label: "SKU",
      renderCell: (value) =>
        createPortal(<button type="button">{value}</button>, document.body),
    });
    render(
      <DataTable
        {...props}
        columns={[WIDE_COLUMNS[1]!, portaled]}
        pinFirstColumn
      />,
    );

    expect(focusAt("a", [0, 100], [0, 50])).toBe(50);
  });

  it("scrolls nothing for focus while nothing is pinned", () => {
    const onError = vi.fn();
    window.addEventListener("error", onError);
    render(<DataTable {...props} />);

    expect(focusAt("Quantity", [0, 100], [92, 150])).toBe(50);
    window.removeEventListener("error", onError);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("DataTable column control", () => {
  const props = {
    ...baseProps,
    columns: WIDE_COLUMNS,
    rows: PARTS,
    loading: false,
    datasetReady: true,
    errorMessage: null,
  };
  const withLabel = { ...labels, columnVisibility: "Columns" };

  /** The boxes in the control's group, in order. */
  const boxes = () =>
    within(
      screen.getByRole("group", { name: "Columns" }),
    ).getAllByRole<HTMLInputElement>("checkbox");

  it("renders no control without a change handler", () => {
    const { container } = render(<DataTable {...props} labels={withLabel} />);

    expect(container.querySelector("details")).toBeNull();
  });

  it("renders no control for labels that predate it", () => {
    const { container } = render(
      <DataTable {...props} onHiddenColumnsChange={vi.fn()} />,
    );

    expect(container.querySelector("details")).toBeNull();
  });

  it("stays open through a search that matches nothing, a refetch and a failure", async () => {
    const user = userEvent.setup();
    const control = {
      ...props,
      labels: withLabel,
      onHiddenColumnsChange: vi.fn(),
    };
    const { rerender } = render(<DataTable {...control} />);
    await user.click(screen.getByText("Columns"));
    const [first] = boxes();
    first!.focus();

    for (const view of [
      { rows: [] },
      { rows: [], loading: true },
      { errorMessage: "The part data could not be downloaded." },
      {},
    ]) {
      rerender(<DataTable {...control} {...view} />);
      expect(first).toBeVisible();
      expect(first).toHaveFocus();
    }
  });

  it("renders no control until the rows have arrived once", () => {
    const { container } = render(
      <DataTable
        {...props}
        datasetReady={false}
        labels={withLabel}
        onHiddenColumnsChange={vi.fn()}
      />,
    );

    expect(container.querySelector("details")).toBeNull();
  });

  it("opens onto one checked box per column, in column order", async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        {...props}
        labels={withLabel}
        onHiddenColumnsChange={vi.fn()}
      />,
    );

    expect(screen.queryByRole("checkbox")).toBeNull();

    await user.click(screen.getByText("Columns"));

    expect(boxes().map((box) => box.closest("label")?.textContent)).toEqual([
      "SKU",
      "Quantity",
      "Total",
    ]);
    for (const box of boxes()) {
      expect(box).toBeVisible();
      expect(box).toBeChecked();
    }
  });

  it("reports the hidden ids with a column added or taken away", async () => {
    const user = userEvent.setup();
    const changed = vi.fn<(ids: readonly string[]) => void>();
    const table = (hiddenColumnIds: readonly ("sku" | "qty" | "total")[]) => (
      <DataTable
        {...props}
        labels={withLabel}
        state={{ ...DEFAULT_TABLE_STATE, hiddenColumnIds }}
        onHiddenColumnsChange={changed}
      />
    );
    const { rerender } = render(table(["total"]));
    await user.click(screen.getByText("Columns"));

    await user.click(screen.getByRole("checkbox", { name: "SKU" }));
    expect(changed).toHaveBeenLastCalledWith(["sku", "total"]);

    rerender(table(["sku", "total"]));
    await user.click(screen.getByRole("checkbox", { name: "SKU" }));
    expect(changed).toHaveBeenLastCalledWith(["total"]);
  });

  it("disables the box of the only column left", async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        {...props}
        labels={withLabel}
        state={{ ...DEFAULT_TABLE_STATE, hiddenColumnIds: ["sku", "total"] }}
        onHiddenColumnsChange={vi.fn()}
      />,
    );

    await user.click(screen.getByText("Columns"));

    expect(boxes().map((box) => box.disabled)).toEqual([false, true, false]);
  });

  it("checks every box for a state that names every column, and hides only the one unchecked", async () => {
    const user = userEvent.setup();
    const changed = vi.fn<(ids: readonly string[]) => void>();
    render(
      <DataTable
        {...props}
        labels={withLabel}
        state={{
          ...DEFAULT_TABLE_STATE,
          hiddenColumnIds: ["sku", "qty", "total"],
        }}
        onHiddenColumnsChange={changed}
      />,
    );
    await user.click(screen.getByText("Columns"));

    for (const box of boxes()) expect(box).toBeChecked();

    await user.click(screen.getByRole("checkbox", { name: "Quantity" }));
    expect(changed).toHaveBeenLastCalledWith(["qty"]);
  });
});

describe("DataTable sticky header", () => {
  it("is off unless asked for", () => {
    const props = {
      ...baseProps,
      rows: [{ sku: "a", qty: 1 }],
      loading: false,
      datasetReady: true,
      errorMessage: null,
    };
    const { rerender } = render(<DataTable {...props} />);
    const container = screen.getByRole("table").parentElement;

    expect(container).not.toHaveClass(styles.stickyHeader!);

    rerender(<DataTable {...props} stickyHeader />);

    expect(container).toHaveClass(styles.stickyHeader!);
  });
});

describe("DataTable filtering", () => {
  /** Counts how often the filter reads a row. */
  const read = vi.fn((part: Part) => part.sku);
  const spied = [
    {
      ...columns<Part>(collatorFor("en-US")).key("sku", { label: "SKU" }),
      filter: { type: "values" as const, read },
    },
    PART_COLUMNS[1]!,
  ];
  const props = {
    ...baseProps,
    columns: spied,
    rows: PARTS,
    loading: false,
    datasetReady: true,
    errorMessage: null,
  };
  const skuFilter = [
    { columnId: "sku", type: "values", values: ["a", "c"] },
  ] as const;
  const cells = () =>
    screen.getAllByRole("cell").map((cell) => cell.textContent);

  it("shows the filtered rows, counts them everywhere, and still sorts", () => {
    render(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
          filters: skuFilter,
        }}
      />,
    );

    expect(cells()).toEqual(["c", "1", "a", "3"]);
    expect(screen.getByRole("table")).toHaveAttribute("aria-rowcount", "3");
    expect(screen.getByRole("table")).toHaveAccessibleName(
      "Parts, 2 entries, sorted by Quantity asc",
    );
    expect(document.body).toHaveTextContent("Showing 2 parts out of 2");
  });

  it("ignores a filter on a column that declares none", () => {
    render(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          filters: [{ columnId: "qty", type: "values", values: ["3"] }],
        }}
      />,
    );

    expect(screen.getByRole("table")).toHaveAttribute("aria-rowcount", "4");
  });

  it("does not filter again for a change of page", () => {
    const state = { ...DEFAULT_TABLE_STATE, filters: skuFilter };
    const { rerender } = render(<DataTable {...props} state={state} />);
    const calls = read.mock.calls.length;
    expect(calls).toBeGreaterThan(0);

    rerender(<DataTable {...props} state={{ ...state, page: 2 }} />);

    expect(read).toHaveBeenCalledTimes(calls);
  });
});

describe("DataTable clearing an empty filtered view under a sort", () => {
  // Past the size sorted inside the render, so the full order runs across frames.
  const many: readonly Part[] = Array.from({ length: 6_000 }, (_, index) => ({
    sku: `p${index}`,
    qty: index,
  }));
  const ranged = columns<Part>(collatorFor("en-US"));
  const props = {
    ...baseProps,
    columns: [
      ranged.key("sku", { label: "SKU" }),
      ranged.key("qty", { label: "Quantity", filter: "range" }),
    ],
    rows: many,
    loading: false,
    datasetReady: true,
    errorMessage: null,
  };
  const sortedBy = (min: number, max: number) => ({
    ...DEFAULT_TABLE_STATE,
    sortColumnId: "qty" as const,
    sortDirection: "desc" as const,
    filters: [{ columnId: "qty", type: "range", min, max }] as const,
  });

  it("keeps the last rows on screen, busy, instead of reading as a download", async () => {
    const { rerender } = render(
      <DataTable {...props} state={sortedBy(0, 9)} />,
    );
    rerender(<DataTable {...props} state={sortedBy(9, 0)} />);
    expect(screen.getByText("No parts found")).toBeInTheDocument();

    rerender(
      <DataTable
        {...props}
        state={{ ...sortedBy(0, 0), filters: undefined }}
      />,
    );

    expect(screen.queryByText("Loading parts...")).not.toBeInTheDocument();
    const scroller = screen.getByRole("table").parentElement;
    expect(scroller).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("cell", { name: "p9" })).toBeInTheDocument();
    await vi.waitFor(
      () => {
        expect(screen.getByRole("cell", { name: "p5999" })).toBeInTheDocument();
      },
      { timeout: 10_000 },
    );
  });
});

describe("DataTable column widths", () => {
  const props = {
    ...baseProps,
    columns: WIDE_COLUMNS,
    rows: PARTS,
    loading: false,
    datasetReady: true,
    errorMessage: null,
  };

  /** Each header cell's inline width, in column order. */
  const headerWidths = () =>
    screen.getAllByRole("columnheader").map((header) => header.style.width);

  /** A first column that asks for a width of its own. */
  const SIZED_COLUMNS = [
    // A builder of its own, since one refuses an id twice.
    columns<Part>(collatorFor("en-US")).key("sku", {
      label: "SKU",
      width: "7rem",
    }),
    WIDE_COLUMNS[1]!,
    WIDE_COLUMNS[2]!,
  ];

  it("marks the scroller resizable only with the prop", () => {
    const scroller = () => screen.getByRole("table").parentElement;
    const { rerender } = render(<DataTable {...props} />);

    expect(scroller()).not.toHaveClass(styles.resizable!);

    rerender(<DataTable {...props} columnWidths={{ wide: [], narrow: [] }} />);

    expect(scroller()).toHaveClass(styles.resizable!);
  });

  it("changes no header style without the prop", () => {
    render(<DataTable {...props} columns={SIZED_COLUMNS} />);

    expect(
      screen
        .getAllByRole("columnheader")
        .map((header) => header.getAttribute("style")),
    ).toEqual(["width: 7rem;", null, null]);
  });

  it("gives every visible column a percentage once one has a share", () => {
    render(
      <DataTable
        {...props}
        columnWidths={{ wide: [{ columnId: "qty", share: 20 }], narrow: [] }}
      />,
    );

    expect(headerWidths()).toEqual([
      expect.stringMatching(/^33\.3+\d*%$/),
      expect.stringMatching(/^33\.3+\d*%$/),
      expect.stringMatching(/^33\.3+\d*%$/),
    ]);
  });

  it("draws a column given a share of 0 at the average of the others", () => {
    render(
      <DataTable
        {...props}
        columnWidths={{
          wide: [
            { columnId: "sku", share: 0 },
            { columnId: "qty", share: 25 },
            { columnId: "total", share: 25 },
          ],
          narrow: [],
        }}
      />,
    );

    expect(headerWidths()[0]).toMatch(/^33\.3+\d*%$/);
  });

  it("scales the shares of the columns left visible", () => {
    render(
      <DataTable
        {...props}
        state={{ ...DEFAULT_TABLE_STATE, hiddenColumnIds: ["total"] }}
        columnWidths={{
          wide: [
            { columnId: "sku", share: 45 },
            { columnId: "qty", share: 15 },
            { columnId: "total", share: 40 },
          ],
          narrow: [],
        }}
      />,
    );

    expect(headerWidths()).toEqual(["75%", "25%"]);
  });

  it("draws a share in place of a column's own width", () => {
    render(
      <DataTable
        {...props}
        columns={SIZED_COLUMNS}
        columnWidths={{
          wide: [
            { columnId: "sku", share: 50 },
            { columnId: "qty", share: 30 },
            { columnId: "total", share: 20 },
          ],
          narrow: [],
        }}
      />,
    );

    expect(headerWidths()).toEqual(["50%", "30%", "20%"]);
  });

  it("keeps a column's own width when the prop holds nothing usable", () => {
    render(
      <DataTable
        {...props}
        columns={SIZED_COLUMNS}
        columnWidths={{ wide: [{ columnId: "sku", share: -5 }], narrow: [] }}
      />,
    );

    expect(headerWidths()).toEqual(["7rem", "", ""]);
  });

  /** Both lists, every column in each. */
  const BOTH_WIDTHS: ColumnWidths<"sku" | "qty" | "total"> = {
    wide: [
      { columnId: "sku", share: 50 },
      { columnId: "qty", share: 30 },
      { columnId: "total", share: 20 },
    ],
    narrow: [
      { columnId: "sku", size: 200 },
      { columnId: "qty", size: 120 },
      { columnId: "total", size: 160 },
    ],
  };

  it("draws the shares only while the screen is wide", () => {
    setNarrow(true);
    render(<DataTable {...props} columnWidths={BOTH_WIDTHS} />);
    expect(headerWidths()).toEqual(["", "", ""]);

    act(() => setNarrow(false));
    expect(headerWidths()).toEqual(["50%", "30%", "20%"]);

    act(() => setNarrow(true));
    expect(headerWidths()).toEqual(["", "", ""]);
  });

  it("asks for the layout only with the prop", () => {
    const { rerender } = render(<DataTable {...props} />);
    expect(mediaListenerCount(NARROW_QUERY)).toBe(0);

    rerender(<DataTable {...props} columnWidths={BOTH_WIDTHS} />);

    expect(mediaListenerCount(NARROW_QUERY)).toBe(1);
  });

  it("draws the shares in a server render", () => {
    setNarrow(true);

    const markup = renderToString(
      <DataTable {...props} columnWidths={BOTH_WIDTHS} />,
    );

    expect(markup).toContain("width:50%");
  });

  /** Each header button's inline minimum, in column order. */
  const headerSizes = () =>
    screen
      .getAllByRole("columnheader")
      .map((header) => header.querySelector("button")!.getAttribute("style"));

  /** The style a saved size becomes, the cell's padding counted in. */
  const minimum = (size: number) =>
    `min-inline-size: calc(${size}px - 2 * var(--yart-space-4));`;

  it("gives a narrow screen's columns their sizes, but not the pinned one", () => {
    setNarrow(true);
    render(<DataTable {...props} pinFirstColumn columnWidths={BOTH_WIDTHS} />);

    expect(headerSizes()).toEqual([null, minimum(120), minimum(160)]);
  });

  it("sizes the first column when nothing is pinned", () => {
    setNarrow(true);
    render(<DataTable {...props} columnWidths={BOTH_WIDTHS} />);

    expect(headerSizes()).toEqual([minimum(200), minimum(120), minimum(160)]);
  });

  it("draws no size on a wide screen", () => {
    render(<DataTable {...props} columnWidths={BOTH_WIDTHS} />);

    expect(headerSizes()).toEqual([null, null, null]);
  });
});
