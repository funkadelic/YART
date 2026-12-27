import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { collatorFor } from "../../i18n/format";
import { toggleDetails } from "../../test/toggleDetails";
import { columns } from "./column";
import { DataTable, type DataTableLabels } from "./DataTable";
import { distinctValues } from "./filterRows";
import { DEFAULT_TABLE_STATE, type ColumnFilter } from "./tableState";

/** A row type the application never has. */
interface Part {
  sku: string;
  bin: string | null;
  qty: number;
}

/** The bin column's filter reader, apart from its cells so calls can be counted. */
const readBin = vi.fn((part: Part) => part.bin ?? "");

const builder = columns<Part>(collatorFor("en-US"));

/** One column per filter kind, and one with none. */
const COLUMNS = [
  builder.key("sku", { label: "SKU" }),
  {
    ...builder.key("bin", { label: "Bin" }),
    filter: { type: "values" as const, read: readBin },
  },
  builder.key("qty", { label: "Quantity", filter: "range" }),
];

/** Bins out of order, one of them missing and one repeated. */
const PARTS: readonly Part[] = [
  { sku: "a", bin: "south", qty: 1 },
  { sku: "b", bin: null, qty: 5 },
  { sku: "c", bin: "North", qty: 9 },
  { sku: "d", bin: "south", qty: 2 },
];

/** One part per bin, `count` bins in all. */
const binned = (count: number): readonly Part[] =>
  Array.from({ length: count }, (_, index) => ({
    sku: `s${index}`,
    bin: `bin ${index}`,
    qty: index,
  }));

const labels: DataTableLabels = {
  loading: "Loading parts...",
  empty: "No parts found",
  emptyAnnouncement: "No parts found for that search",
  results: (shown, total) => `Showing ${shown} parts out of ${total}`,
  caption: (total) => `Parts, ${total} entries`,
  error: (message) => `Error: ${message}`,
  retry: "Try again",
  sortedAnnouncement: (column, direction) => `Sorted by ${column} ${direction}`,
  sortClearedAnnouncement: "Sort cleared",
  unsorted: "unsorted",
  sortSummary: (column, direction) => `sorted by ${column} ${direction}`,
  filters: {
    panel: "Filters",
    control: (column) => `Filter by ${column}`,
    find: "Find a value",
    blank: "(blank)",
    values: (column, values) => `${column}: ${values.join("; ")}`,
    range: (column, min, max) => `${column}: ${min} to ${max}`,
    clearValues: (column, values) => `Clear ${column}: ${values.join("; ")}`,
    clearRange: (column, min, max) => `Clear ${column}: ${min} to ${max}`,
    minimum: "Minimum",
    maximum: "Maximum",
    clearAll: "Clear all filters",
  },
  pagination: {
    pageSize: "Per page:",
    navigation: "Pagination",
    firstPage: "First",
    previousPage: "Previous",
    nextPage: "Next",
    lastPage: "Last",
    pageStatus: (page, totalPages) => `Page ${page} of ${totalPages}`,
  },
};

/** The bin list and the quantity range the cases start from. */
const bins = (...values: string[]) =>
  ({ columnId: "bin", type: "values", values }) as const;
const QTY = { columnId: "qty", type: "range", min: 1, max: 5 } as const;

/** The props every case shares, over a spied filter handler. */
const propsWith = (
  filters?: readonly ColumnFilter<"sku" | "bin" | "qty">[],
) => ({
  rows: PARTS,
  columns: COLUMNS,
  getRowId: (part: Part) => part.sku,
  state: { ...DEFAULT_TABLE_STATE, filters },
  onSortChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  onFiltersChange: vi.fn(),
  loading: false,
  datasetReady: true,
  errorMessage: null,
  labels,
});

/** Opens the menu if need be, then a column's disclosure, and returns its group. */
const open = async (
  user: ReturnType<typeof userEvent.setup>,
  name = "Filter by Bin",
) => {
  if (!screen.queryByText(name)) toggleDetails("Filters", true);
  await user.click(screen.getByText(name));
  return screen.findByRole("group", { name });
};

/** The labels beside the group's boxes, in order. */
const listed = (group: HTMLElement) =>
  within(group)
    .queryAllByRole("checkbox")
    .map((box) => box.closest("label")?.textContent);

/** The summary of a menu, or of a column's filter inside it. */
const summary = (name = "Filters") =>
  required(screen.getByText(name).closest("summary"));

/** Fails the test instead of passing null along. */
function required<T>(value: T | null): T {
  if (value === null) throw new Error("missing element");
  return value;
}

describe("distinctValues", () => {
  it("gives each value once in the column's ascending order, the blank last", () => {
    const column = required(COLUMNS[1] ?? null);

    expect(distinctValues(PARTS, column, readBin)).toEqual([
      "North",
      "south",
      "",
    ]);
  });
});

describe("ColumnFilters", () => {
  it.each([
    ["without the handler", { onFiltersChange: undefined }],
    ["without the labels", { labels: { ...labels, filters: undefined } }],
    ["before the rows have arrived", { datasetReady: false }],
    ["over columns that declare no filter", { columns: [COLUMNS[0]!] }],
  ])("renders nothing extra %s", (_label, override) => {
    const props = { ...propsWith([bins("south")]), ...override };
    const { container } = render(<DataTable {...props} />);
    // Two live regions, then the view.
    const baseline = props.datasetReady ? 4 : 3;

    expect(container.querySelector("details")).toBeNull();
    expect(screen.queryByRole("button", { name: /Clear/ })).toBeNull();
    expect(container.children).toHaveLength(baseline);
  });

  it("builds no list until it is opened, then one box per value, uncounted", async () => {
    const user = userEvent.setup({ delay: null });
    render(<DataTable {...propsWith()} />);

    expect(screen.queryByRole("checkbox")).toBeNull();

    expect(listed(await open(user))).toEqual(["North", "south", "(blank)"]);
  });

  it.each([
    [10, 0],
    [11, 1],
  ])("gives %i values %i box to narrow them", async (count, boxes) => {
    const user = userEvent.setup({ delay: null });
    render(<DataTable {...propsWith()} rows={binned(count)} />);

    const group = await open(user);

    expect(
      within(group).queryAllByRole("searchbox", { name: "Find a value" }),
    ).toHaveLength(boxes);
  });

  it("narrows ignoring case, and drops the term once the list is short", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith();
    const long = [...binned(10), ...PARTS];
    const { rerender } = render(<DataTable {...props} rows={long} />);
    const group = await open(user);

    await user.type(
      within(group).getByRole("searchbox", { name: "Find a value" }),
      "NOR",
    );
    expect(listed(group)).toEqual(["North"]);

    rerender(<DataTable {...props} />);
    expect(listed(group)).toEqual(["North", "south", "(blank)"]);
  });

  it("narrows by the blank label", async () => {
    const user = userEvent.setup({ delay: null });
    render(<DataTable {...propsWith()} rows={[...binned(10), ...PARTS]} />);
    const group = await open(user);

    await user.type(within(group).getByRole("searchbox"), "blank");

    expect(listed(group)).toEqual(["(blank)"]);
  });

  it("adds a checked value and keeps the other columns' filters", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith([QTY]);
    render(<DataTable {...props} />);
    await open(user);

    await user.click(screen.getByRole("checkbox", { name: "(blank)" }));

    // Column order, whatever order they were set in.
    expect(props.onFiltersChange).toHaveBeenLastCalledWith([bins(""), QTY]);
  });

  it("reports no filter for the column once the last value is unchecked", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith([bins("south"), QTY]);
    render(<DataTable {...props} />);
    await open(user);

    await user.click(screen.getByRole("checkbox", { name: "south" }));

    expect(props.onFiltersChange).toHaveBeenLastCalledWith([QTY]);
    expect(screen.getByRole("checkbox", { name: "south" })).toHaveFocus();
  });

  it("lists a chosen value the rows no longer hold first, and hands focus on", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith([bins("east")]);
    render(<DataTable {...props} />);
    const group = await open(user);

    expect(listed(group)).toEqual(["east", "North", "south", "(blank)"]);
    expect(screen.getByRole("checkbox", { name: "east" })).toBeChecked();

    await user.click(screen.getByRole("checkbox", { name: "east" }));

    expect(props.onFiltersChange).toHaveBeenLastCalledWith([]);
    expect(summary("Filter by Bin")).toHaveFocus();
  });

  it("names a filter on a hidden column under a closed menu and clears that one only", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith([bins("south", ""), QTY]);
    render(
      <DataTable
        {...props}
        state={{ ...props.state, hiddenColumnIds: ["bin"] }}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Clear Bin: south; (blank)" }),
    );

    expect(props.onFiltersChange).toHaveBeenLastCalledWith([QTY]);
    expect(summary()).toHaveFocus();
  });

  it("names a range and clears it", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith([bins("south"), QTY]);
    render(<DataTable {...props} />);

    await user.click(
      screen.getByRole("button", { name: "Clear Quantity: 1 to 5" }),
    );

    expect(props.onFiltersChange).toHaveBeenLastCalledWith([bins("south")]);
    expect(summary()).toHaveFocus();
  });

  it("offers to clear all only once two filters are on", async () => {
    const user = userEvent.setup({ delay: null });
    const one = propsWith([bins("south")]);
    const { rerender } = render(<DataTable {...one} />);

    expect(
      screen.queryByRole("button", { name: "Clear all filters" }),
    ).toBeNull();

    const two = propsWith([bins("south"), QTY]);
    rerender(<DataTable {...two} />);
    await user.click(screen.getByRole("button", { name: "Clear all filters" }));

    expect(two.onFiltersChange).toHaveBeenLastCalledWith([]);
    expect(summary()).toHaveFocus();
  });

  it("stays open and keeps focus through an empty result, a refetch and a failure", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith([bins("south")]);
    const { rerender } = render(<DataTable {...props} />);
    await open(user);
    const box = screen.getByRole("checkbox", { name: "south" });
    box.focus();

    for (const view of [
      { rows: [] },
      { rows: [], loading: true },
      { errorMessage: "The part data could not be downloaded." },
      {},
    ]) {
      rerender(<DataTable {...props} {...view} />);
      expect(box).toBeVisible();
      expect(box).toHaveFocus();
    }
  });

  it("reads the values once for each rows array", async () => {
    const user = userEvent.setup({ delay: null });
    const props = propsWith();
    const { rerender } = render(<DataTable {...props} />);
    readBin.mockClear();
    await open(user);
    expect(readBin).toHaveBeenCalledTimes(PARTS.length);

    // Closing and reopening, another column's filter, a page and a sort.
    await user.click(screen.getByText("Filter by Bin"));
    await open(user);
    rerender(
      <DataTable {...props} state={{ ...props.state, filters: [QTY] }} />,
    );
    rerender(<DataTable {...props} state={{ ...props.state, page: 2 }} />);
    rerender(
      <DataTable
        {...props}
        state={{
          ...props.state,
          sortColumnId: "qty",
          sortDirection: "asc",
        }}
      />,
    );

    expect(readBin).toHaveBeenCalledTimes(PARTS.length);
  });
});

describe("ColumnFilters ranges", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Opens the menu and the quantity disclosure without waiting on the toggle task. */
  const openRange = () => {
    toggleDetails("Filters", true);
    toggleDetails("Filter by Quantity", true);
  };

  /** One of the two number boxes. */
  const box = (name: "Minimum" | "Maximum") =>
    screen.getByRole<HTMLInputElement>("spinbutton", { name });

  /** Types a whole value into a box. */
  const enter = (name: "Minimum" | "Maximum", value: string) =>
    fireEvent.change(box(name), { target: { value } });

  /** Moves the clock, rendering whatever the pause commits. */
  const pause = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  it("gives a range column two number boxes holding the bounds", () => {
    render(<DataTable {...propsWith([QTY])} />);
    expect(screen.queryByRole("spinbutton")).toBeNull();

    openRange();

    expect(
      screen.getByRole("group", { name: "Filter by Quantity" }),
    ).toContainElement(box("Minimum"));
    expect(box("Minimum")).toHaveValue(1);
    expect(box("Maximum")).toHaveValue(5);
    expect(box("Minimum")).toHaveAttribute("step", "any");
  });

  it("reports both bounds once, after the pause", () => {
    vi.useFakeTimers();
    const props = propsWith([bins("south")]);
    render(<DataTable {...props} />);
    openRange();

    enter("Minimum", "2");
    pause(149);
    expect(props.onFiltersChange).not.toHaveBeenCalled();
    pause(1);

    expect(props.onFiltersChange).toHaveBeenCalledExactlyOnceWith([
      bins("south"),
      { columnId: "qty", type: "range", min: 2, max: undefined },
    ]);
  });

  it("reports nothing for a box changed and changed back inside the pause", () => {
    vi.useFakeTimers();
    const props = propsWith([QTY]);
    render(<DataTable {...props} />);
    openRange();

    enter("Minimum", "12");
    pause(100);
    enter("Minimum", "1");
    pause(150);

    expect(props.onFiltersChange).not.toHaveBeenCalled();
  });

  it("reports a reversed range as typed, which keeps no row", () => {
    vi.useFakeTimers();
    const props = propsWith();
    const { rerender } = render(<DataTable {...props} />);
    openRange();

    enter("Minimum", "9");
    enter("Maximum", "-1");
    pause(150);

    const reversed = {
      columnId: "qty",
      type: "range",
      min: 9,
      max: -1,
    } as const;
    expect(props.onFiltersChange).toHaveBeenLastCalledWith([reversed]);
    rerender(
      <DataTable {...props} state={{ ...props.state, filters: [reversed] }} />,
    );
    expect(screen.getByText("No parts found")).toBeInTheDocument();
  });

  it("follows bounds changed from outside, both boxes at once", () => {
    const props = propsWith([QTY]);
    const { rerender } = render(<DataTable {...props} />);
    openRange();
    const withFilters = (filters: readonly ColumnFilter<"qty">[]) => (
      <DataTable {...props} state={{ ...props.state, filters }} />
    );

    rerender(withFilters([{ columnId: "qty", type: "range", max: 7 }]));
    expect(box("Minimum")).toHaveValue(null);
    expect(box("Maximum")).toHaveValue(7);

    rerender(withFilters([{ columnId: "qty", type: "range", min: 3 }]));
    expect(box("Minimum")).toHaveValue(3);
    expect(box("Maximum")).toHaveValue(null);

    rerender(withFilters([]));
    expect(box("Minimum")).toHaveValue(null);
    expect(box("Maximum")).toHaveValue(null);
  });

  /** Closes the quantity disclosure without waiting on the toggle task. */
  const closeRange = () => toggleDetails("Filter by Quantity", false);

  /** A table that keeps its own filters, as a caller does. */
  function Controlled({
    initial,
    report,
  }: {
    readonly initial: readonly ColumnFilter<"sku" | "bin" | "qty">[];
    readonly report: (filters: readonly ColumnFilter<string>[]) => void;
  }) {
    const [filters, setFilters] = useState(initial);
    const props = propsWith(filters);
    return (
      <DataTable
        {...props}
        onFiltersChange={(next) => {
          report(next);
          setFilters(next);
        }}
      />
    );
  }

  it("keeps what the boxes show when their names change language", () => {
    vi.useFakeTimers();
    const report = vi.fn();
    const props = propsWith();
    const spanish: DataTableLabels = {
      ...labels,
      filters: {
        ...required(labels.filters ?? null),
        minimum: "Mínimo",
        maximum: "Máximo",
      },
    };
    let filters: readonly ColumnFilter<"sku" | "bin" | "qty">[] = [];
    const view = (shown: DataTableLabels) => (
      <DataTable
        {...props}
        labels={shown}
        state={{ ...props.state, filters }}
        onFiltersChange={(next) => {
          filters = next;
          report(next);
        }}
      />
    );
    const { rerender } = render(view(labels));
    openRange();
    enter("Minimum", "2");
    pause(150);
    rerender(view(labels));

    rerender(view(spanish));

    const named = (name: string) =>
      screen.getByRole<HTMLInputElement>("spinbutton", { name });
    expect(named("Mínimo")).toHaveValue(2);
    fireEvent.change(named("Máximo"), { target: { value: "7" } });
    pause(150);
    expect(report).toHaveBeenLastCalledWith([
      { columnId: "qty", type: "range", min: 2, max: 7 },
    ]);
  });

  it("applies a bound still pending when the panel closes, once", () => {
    vi.useFakeTimers();
    const report = vi.fn();
    render(<Controlled initial={[]} report={report} />);
    openRange();
    enter("Minimum", "2");

    closeRange();

    expect(report).toHaveBeenCalledExactlyOnceWith([
      { columnId: "qty", type: "range", min: 2, max: undefined },
    ]);
    pause(150);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("reports nothing for a panel closed with nothing pending", () => {
    const report = vi.fn();
    render(<Controlled initial={[QTY]} report={report} />);
    openRange();

    closeRange();

    expect(report).not.toHaveBeenCalled();
  });

  it("drops a pending bound on a traversal that leaves the filters alone", () => {
    vi.useFakeTimers();
    const report = vi.fn();
    render(<Controlled initial={[QTY]} report={report} />);
    openRange();
    enter("Minimum", "4");

    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    pause(150);

    expect(report).not.toHaveBeenCalled();
    expect(box("Minimum")).toHaveValue(1);
    expect(box("Maximum")).toHaveValue(5);
    closeRange();
    expect(report).not.toHaveBeenCalled();
  });

  it.each([
    ["Clear all filters"],
    ["Clear Bin: south"],
    ["Clear Quantity: 1 to 5"],
  ])("never applies a pending bound after %s", (name) => {
    vi.useFakeTimers();
    const report = vi.fn();
    render(<Controlled initial={[bins("south"), QTY]} report={report} />);
    openRange();
    box("Minimum").focus();
    enter("Minimum", "4");
    const button = screen.getByRole("button", { name });

    // The press takes focus, then is held past the pause before it lands.
    fireEvent.pointerDown(button);
    act(() => {
      button.focus();
    });
    pause(150);
    expect(report).not.toHaveBeenCalled();
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    pause(150);

    expect(screen.queryByRole("spinbutton")).toBeNull();
    // One report, the clear itself, built from the filters as they were.
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.lastCall?.[0]).not.toContainEqual(
      expect.objectContaining({ min: 4 }),
    );
  });

  it.each([
    ["released elsewhere", "pointerup"],
    ["canceled", "pointercancel"],
    ["taken by a context menu", "contextmenu"],
  ])("applies a pending bound after a press on clear is %s", (_label, type) => {
    vi.useFakeTimers();
    const report = vi.fn();
    const { container } = render(
      <Controlled initial={[bins("south"), QTY]} report={report} />,
    );
    // A host may stop the event on its way up.
    container.addEventListener(type, (event) => event.stopPropagation());
    openRange();
    enter("Minimum", "4");

    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Clear all filters" }),
    );
    pause(150);
    expect(report).not.toHaveBeenCalled();
    fireEvent(container, new Event(type, { bubbles: true }));
    pause(150);

    expect(report).toHaveBeenCalledExactlyOnceWith([
      bins("south"),
      { ...QTY, min: 4 },
    ]);
    expect(box("Minimum")).toHaveValue(4);
  });

  it("drops a pending bound when a clear button is pressed by keyboard", () => {
    vi.useFakeTimers();
    const report = vi.fn();
    render(<Controlled initial={[bins("south")]} report={report} />);
    openRange();
    enter("Minimum", "4");

    // A keyboard press is a click with no pointer before it.
    fireEvent.click(screen.getByRole("button", { name: "Clear Bin: south" }));
    pause(150);

    openRange();

    expect(report).toHaveBeenCalledExactlyOnceWith([]);
    expect(box("Minimum")).toHaveValue(null);
    expect(box("Maximum")).toHaveValue(null);
  });

  it("gives up focus on a wheel turn, so the box does not step", () => {
    render(<DataTable {...propsWith([QTY])} />);
    openRange();
    box("Minimum").focus();

    fireEvent.wheel(box("Minimum"));

    expect(box("Minimum")).not.toHaveFocus();
  });
});
