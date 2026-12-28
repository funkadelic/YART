import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { toggleDetails } from "../../test/toggleDetails";
import { columns } from "./column";
import { DataTable, type DataTableProps } from "./DataTable";
import { serverView } from "./serverMode";
import { DEFAULT_TABLE_STATE, type TableState } from "./tableState";

/** A row with a column to filter and one to sort. */
interface Part {
  sku: string;
  bin: string;
  qty: number;
}

type PartId = "bin" | "qty" | "sku";

const builder = columns<Part>(collatorFor("en-US"));

const COLUMNS = [
  builder.key("sku", { label: "SKU" }),
  builder.key("bin", { label: "Bin", filter: "values" }),
  builder.key("qty", { label: "Quantity", numeric: true }),
];

/** Twelve parts in an order no sort produces, every other one in the south. */
const PARTS: readonly Part[] = [7, 2, 11, 4, 9, 1, 12, 3, 10, 5, 8, 6].map(
  (qty, index) => ({
    sku: `p${index}`,
    bin: index % 2 === 0 ? "north" : "south",
    qty,
  }),
);

/** Sorted by quantity and filtered to the north, ten to a page. */
const NARROWED: TableState<PartId> = {
  ...DEFAULT_TABLE_STATE,
  sortColumnId: "qty",
  sortDirection: "asc",
  filters: [{ columnId: "bin", type: "values", values: ["north"] }],
  pageSize: 10,
};

/** The third page of ten. */
const PAGE_THREE: TableState<PartId> = {
  ...DEFAULT_TABLE_STATE,
  page: 3,
  pageSize: 10,
};

/** What a server says about that page of the films' row count. */
const SERVER = { rowCount: 8945, page: 3, pageSize: 10 };

const { pagination } = englishTableLabels;

const props = {
  rows: PARTS.slice(0, 10),
  columns: COLUMNS,
  getRowId: (part: Part) => part.sku,
  state: PAGE_THREE,
  onSortChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  onFiltersChange: vi.fn(),
  loading: false,
  datasetReady: true,
  errorMessage: null,
  labels: englishTableLabels,
} satisfies DataTableProps<Part, PartId>;

/** The stock numbers on screen, in order. */
const skus = () =>
  [...document.querySelectorAll("tbody tr")].map(
    (row) => row.firstElementChild!.textContent,
  );

/** Where the first body row sits in the whole result. */
const firstRowIndex = () =>
  document.querySelector("tbody tr")!.getAttribute("aria-rowindex");

/** The table's own row count, header included. */
const rowCount = () => screen.getByRole("table").getAttribute("aria-rowcount");

const caption = () => document.querySelector("caption")!.textContent;

/** A page control, by the name its label gives it. */
const button = (name: string) => screen.getByRole("button", { name });

describe("DataTable in server mode", () => {
  it("shows the rows it is given, whatever state asks to sort, filter and cut", () => {
    const given = { ...props, rows: PARTS, state: NARROWED };
    const { rerender } = render(<DataTable {...given} />);

    // Without the prop the same props narrow the rows.
    expect(skus()).toEqual(["p2", "p4", "p8", "p0", "p10", "p6"].sort(byQty));

    rerender(
      <DataTable {...given} server={{ rowCount: 12, page: 1, pageSize: 10 }} />,
    );
    expect(skus()).toEqual(PARTS.map(({ sku }) => sku));
  });

  it("describes the page by the server's numbers", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <DataTable {...props} server={SERVER} onPageChange={onPageChange} />,
    );

    expect(caption()).toBe(
      englishTableLabels.caption(8945, englishTableLabels.unsorted),
    );
    expect(rowCount()).toBe("8946");
    expect(firstRowIndex()).toBe("22");
    expect(screen.getByText(pagination.pageStatus(3, 895))).toBeInTheDocument();
    expect(
      screen.getByText(englishTableLabels.results(10, 8945)),
    ).toBeInTheDocument();

    await user.click(button(pagination.nextPage));
    expect(onPageChange).toHaveBeenLastCalledWith(4);
    await user.click(button(pagination.lastPage));
    expect(onPageChange).toHaveBeenLastCalledWith(895);
  });

  it("shows the page the server answered with and leaves state alone", () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        {...props}
        state={{ ...PAGE_THREE, page: 900 }}
        server={{ ...SERVER, page: 895 }}
        onPageChange={onPageChange}
      />,
    );

    expect(
      screen.getByText(pagination.pageStatus(895, 895)),
    ).toBeInTheDocument();
    expect(firstRowIndex()).toBe("8942");
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("counts rows and pages by the server's page size", () => {
    render(<DataTable {...props} server={{ ...SERVER, pageSize: 25 }} />);

    expect(firstRowIndex()).toBe("52");
    expect(screen.getByText(pagination.pageStatus(3, 358))).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("10");
  });

  it("calls the result empty on a total of zero, not on an empty page", () => {
    const { rerender } = render(
      <DataTable
        {...props}
        rows={[]}
        server={{ rowCount: 0, page: 1, pageSize: 10 }}
      />,
    );
    expect(screen.getByText(englishTableLabels.empty)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    rerender(
      <DataTable
        {...props}
        rows={[]}
        server={{ rowCount: 50, page: 3, pageSize: 10 }}
      />,
    );
    expect(
      screen.queryByText(englishTableLabels.empty),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(pagination.pageStatus(3, 5))).toBeInTheDocument();
  });

  it("offers the way back from a page past the last one", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <DataTable
        {...props}
        rows={[]}
        server={{ rowCount: 30, page: 9, pageSize: 10 }}
        onPageChange={onPageChange}
      />,
    );

    await user.click(button(pagination.nextPage));
    expect(onPageChange).not.toHaveBeenCalled();
    await user.click(button(pagination.lastPage));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    await user.click(button(pagination.previousPage));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
  });

  it("keeps the pager on an empty page past a single page", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <DataTable
        {...props}
        rows={[]}
        server={{ rowCount: 5, page: 2, pageSize: 10 }}
        onPageChange={onPageChange}
      />,
    );

    await user.click(button(pagination.lastPage));
    expect(onPageChange).toHaveBeenLastCalledWith(1);
  });

  it("takes the sort arrow and the filter chip from state", () => {
    render(<DataTable {...props} state={NARROWED} server={SERVER} />);

    expect(
      screen.getByRole("columnheader", { name: "Quantity" }),
    ).toHaveAttribute("aria-sort", "ascending");
    expect(
      button(englishTableLabels.filters!.clearValues("Bin", ["north"])),
    ).toBeInTheDocument();
  });

  it.each([
    [2.7, { total: 2, firstRow: 3, page: 2, totalPages: 1 }],
    [-1, { total: 0, firstRow: 1, page: 1, totalPages: 1 }],
    [NaN, { total: 0, firstRow: 1, page: 1, totalPages: 1 }],
    [Infinity, { total: 0, firstRow: 1, page: 1, totalPages: 1 }],
  ])("reads %s from a host as a whole number", (value, expected) => {
    const server = { rowCount: value, page: value, pageSize: value };
    const asked = { page: value, pageSize: value };

    expect(serverView(server, asked, false)).toEqual(expected);
    // Only the server may name a page past the last one.
    expect(serverView(server, asked, true)).toEqual({ ...expected, page: 1 });
  });

  it("writes no NaN into the table", () => {
    const { container } = render(
      <DataTable
        {...props}
        server={{ rowCount: 50, page: NaN, pageSize: NaN }}
      />,
    );

    expect(firstRowIndex()).toBe("2");
    expect(container.innerHTML).not.toContain("NaN");
  });
});

/** Orders stock numbers by the quantity each part holds. */
function byQty(a: string, b: string): number {
  const qty = (sku: string) => PARTS.find((part) => part.sku === sku)!.qty;
  return qty(a) - qty(b);
}

/** The page a server has answered with, page one of the films' row count. */
const FIRST = { rowCount: 8945, page: 1, pageSize: 10 };

/** Sorted by stock number, as a user who pressed that header left it. */
const BY_SKU: TableState<PartId> = {
  ...DEFAULT_TABLE_STATE,
  sortColumnId: "sku",
  sortDirection: "asc",
  hasSorted: true,
  pageSize: 10,
};

/** The same view sorted by quantity instead. */
const BY_QTY: TableState<PartId> = { ...BY_SKU, sortColumnId: "qty" };

/** The table as its host renders it, on page one unless told otherwise. */
const at = (
  state: TableState<PartId>,
  extra?: Partial<DataTableProps<Part, PartId>>,
) => <DataTable {...props} server={FIRST} state={state} {...extra} />;

/** The two live regions, which come first in the table's output. */
function regions(container: HTMLElement) {
  const [sort, results] = container.children as unknown as HTMLElement[];
  return { sort: sort!, results: results! };
}

/** Collects every change to a region's content. */
function watch(region: HTMLElement) {
  const observer = new MutationObserver(() => {});
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  return observer;
}

describe("DataTable while a server page loads", () => {
  const bySku = englishTableLabels.sortedAnnouncement("SKU", "asc");
  const byQuantity = englishTableLabels.sortedAnnouncement("Quantity", "asc");
  const counted = englishTableLabels.results(10, 8945);

  it("moves the pager at once and leaves the rows described as they are", () => {
    const { rerender } = render(at(BY_SKU));
    const before = skus();

    rerender(at({ ...BY_SKU, page: 2 }, { loading: true }));

    expect(screen.getByText(pagination.pageStatus(2, 895))).toBeInTheDocument();
    expect(caption()).toBe(
      englishTableLabels.caption(
        8945,
        englishTableLabels.sortSummary("SKU", "asc"),
      ),
    );
    expect(rowCount()).toBe("8946");
    expect(firstRowIndex()).toBe("2");
    expect(screen.getByRole("table").parentElement).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(skus()).toEqual(before);
  });

  it("asks for the page after next on a second press", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const { rerender } = render(at(BY_SKU, { onPageChange }));

    await user.click(button(pagination.nextPage));
    expect(onPageChange).toHaveBeenLastCalledWith(2);

    rerender(at({ ...BY_SKU, page: 2 }, { onPageChange, loading: true }));
    await user.click(button(pagination.nextPage));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
  });

  it("follows a new page size at once, not the row places", () => {
    const server = { ...FIRST, page: 3 };
    const { rerender } = render(at(BY_SKU, { server }));

    rerender(at({ ...BY_SKU, pageSize: 25 }, { server, loading: true }));

    expect(screen.getByRole("combobox")).toHaveValue("25");
    expect(screen.getByText(pagination.pageStatus(1, 358))).toBeInTheDocument();
    expect(firstRowIndex()).toBe("22");
  });

  it("marks a new sort at once and announces it when the rows are in", () => {
    const { container, rerender } = render(at(BY_SKU));
    const { sort } = regions(container);
    const changes = watch(sort);

    rerender(at(BY_QTY, { loading: true }));
    expect(
      screen.getByRole("columnheader", { name: "Quantity" }),
    ).toHaveAttribute("aria-sort", "ascending");
    expect(sort).toHaveTextContent(bySku);
    expect(changes.takeRecords()).toHaveLength(0);

    rerender(at(BY_QTY));
    expect(sort).toHaveTextContent(byQuantity);
  });

  it("says nothing again when paging leaves the count and sort alone", () => {
    const { container, rerender } = render(at(BY_SKU));
    const { sort, results } = regions(container);
    expect(results).toHaveTextContent(counted);
    const changes = [watch(sort), watch(results)];
    const second = { ...BY_SKU, page: 2 };

    rerender(at(second, { loading: true }));
    rerender(at(second, { server: { ...FIRST, page: 2 } }));

    expect(changes.flatMap((watched) => watched.takeRecords())).toHaveLength(0);
  });

  it("announces a new count once, on arrival", () => {
    const { container, rerender } = render(at(BY_SKU));
    const { results } = regions(container);
    const changes = watch(results);
    const searched = { ...BY_SKU, query: "p" };

    rerender(at(searched, { loading: true }));
    expect(changes.takeRecords()).toHaveLength(0);

    rerender(at(searched, { server: { ...FIRST, rowCount: 40 } }));
    expect(changes.takeRecords()).toHaveLength(1);
    expect(results).toHaveTextContent(englishTableLabels.results(10, 40));
  });

  it("keeps to the last page while a view past it is asked for again", () => {
    const past = { ...BY_SKU, page: 999 };
    const server = { ...FIRST, page: 895 };
    const { rerender } = render(at(past, { server }));
    const status = screen.getByText(pagination.pageStatus(895, 895));
    const changes = watch(status);

    rerender(at(past, { server, loading: true }));
    rerender(at(past, { server }));

    expect(changes.takeRecords()).toHaveLength(0);
  });

  it("reads as loading after an empty answer, and announces a second one", () => {
    const none = { rows: [], server: { ...FIRST, rowCount: 0 } };
    const { container, rerender } = render(at(BY_SKU, none));
    const { results } = regions(container);
    expect(results).toHaveTextContent(englishTableLabels.emptyAnnouncement);

    rerender(at(BY_SKU, { ...none, loading: true }));
    expect(screen.getByText(englishTableLabels.loading)).toBeInTheDocument();
    expect(screen.queryByText(englishTableLabels.empty)).toBeNull();
    expect(results).toBeEmptyDOMElement();

    rerender(at(BY_SKU, none));
    expect(screen.getByText(englishTableLabels.empty)).toBeInTheDocument();
    expect(results).toHaveTextContent(englishTableLabels.emptyAnnouncement);
  });

  it("keeps the old sort through a failure and names the new one after", () => {
    const { container, rerender } = render(at(BY_SKU));
    const { sort, results } = regions(container);

    rerender(at(BY_QTY, { loading: true }));
    rerender(at(BY_QTY, { errorMessage: "Down" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(sort).toHaveTextContent(bySku);
    expect(results).toBeEmptyDOMElement();

    rerender(at(BY_QTY, { loading: true }));
    expect(sort).toHaveTextContent(bySku);
    expect(results).toBeEmptyDOMElement();

    rerender(at(BY_QTY));
    expect(sort).toHaveTextContent(byQuantity);
    expect(results).toHaveTextContent(counted);
  });

  it("empties the count beside an error that arrives while still loading", () => {
    const { container, rerender } = render(at(BY_SKU));

    rerender(at(BY_QTY, { loading: true, errorMessage: "Down" }));

    expect(regions(container).results).toBeEmptyDOMElement();
  });

  it("reports a sort settled only once its rows are in", () => {
    const onSortSettled = vi.fn();
    const pending = { onSortSettled, datasetReady: false, loading: true };
    const { rerender } = render(at(BY_SKU, pending));
    rerender(at(BY_SKU, { onSortSettled, datasetReady: false }));
    expect(onSortSettled).not.toHaveBeenCalled();

    rerender(at(BY_SKU, { onSortSettled }));
    expect(onSortSettled).toHaveBeenCalledTimes(1);

    rerender(at(BY_QTY, { onSortSettled, loading: true }));
    rerender(at(BY_QTY, { onSortSettled, errorMessage: "Down" }));
    expect(onSortSettled).toHaveBeenCalledTimes(1);

    rerender(at(BY_QTY, { onSortSettled, loading: true }));
    rerender(at(BY_QTY, { onSortSettled }));
    expect(onSortSettled).toHaveBeenCalledTimes(2);
    expect(onSortSettled).toHaveBeenLastCalledWith("qty", "asc", undefined);
  });

  it("empties both regions without the prop, and refills them", () => {
    const client = { server: undefined };
    const { container, rerender } = render(at(BY_SKU, client));
    const { sort, results } = regions(container);
    const shown = englishTableLabels.results(10, 10);
    expect(results).toHaveTextContent(shown);

    rerender(at(BY_SKU, { ...client, loading: true }));
    expect(results).toBeEmptyDOMElement();
    expect(sort).toHaveTextContent(bySku);

    rerender(at(BY_SKU, client));
    expect(results).toHaveTextContent(shown);
  });
});

/** A second builder, since one issues each id once. */
const ranged = columns<Part>(collatorFor("en-US"));

/** The value list on bins beside a range on quantity. */
const RANGED = [
  ranged.key("sku", { label: "SKU" }),
  ranged.key("bin", { label: "Bin", filter: "values" }),
  ranged.key("qty", { label: "Quantity", filter: "range" }),
];

const { filters: filterLabels } = englishTableLabels;

/** The bin filter on the named values. */
const bins = (...values: string[]) =>
  ({ columnId: "bin", type: "values", values }) as const;

/** A bin list as a host passes it. */
const listOf = (...values: string[]) => [{ columnId: "bin" as const, values }];

/** A state with these filters on. */
const filteredBy = (
  ...filters: NonNullable<TableState<PartId>["filters"]>
): TableState<PartId> => ({ ...DEFAULT_TABLE_STATE, filters });

/** Whether the Filters menu is offered. */
const filtersMenu = () => screen.queryByText(filterLabels!.panel);

/** Opens the Filters menu and the bin section, and returns its group. */
async function openBins(user: ReturnType<typeof userEvent.setup>) {
  toggleDetails(filterLabels!.panel, true);
  const name = filterLabels!.control("Bin");
  await user.click(screen.getByText(name));
  return screen.findByRole("group", { name });
}

/** The labels beside the group's boxes, in order. */
const listed = (group: HTMLElement) =>
  within(group)
    .queryAllByRole("checkbox")
    .map((box) => box.closest("label")!.textContent);

describe("DataTable with value lists from the host", () => {
  it("lists them in the host's order and reports the whole next list", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    const qty = { columnId: "qty", type: "range", min: 2 } as const;
    render(
      <DataTable
        {...props}
        columns={RANGED}
        state={filteredBy(qty)}
        server={SERVER}
        filterValues={listOf("west", "east", "mid")}
        onFiltersChange={onFiltersChange}
      />,
    );

    const group = await openBins(user);
    expect(listed(group)).toEqual(["west", "east", "mid"]);

    await user.click(within(group).getByRole("checkbox", { name: "east" }));
    expect(onFiltersChange).toHaveBeenLastCalledWith([
      bins("east"),
      { ...qty, max: undefined },
    ]);
  });

  it("shows a repeated value as one box", async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        {...props}
        server={SERVER}
        filterValues={listOf("east", "east", "west")}
      />,
    );

    expect(listed(await openBins(user))).toEqual(["east", "west"]);
  });

  it("follows a new list while open and leaves the columns alone", async () => {
    const user = userEvent.setup();
    const before = [...RANGED];
    const table = (values: string[]) => (
      <DataTable
        {...props}
        columns={RANGED}
        server={SERVER}
        filterValues={listOf(...values)}
      />
    );
    const { rerender } = render(table(["east", "west"]));
    const group = await openBins(user);

    rerender(table(["mid", "east"]));

    expect(listed(group)).toEqual(["mid", "east"]);
    RANGED.forEach((column, index) => expect(column).toBe(before[index]));
  });

  it("lists a chosen value the list lacks first, so it can be unchecked", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    render(
      <DataTable
        {...props}
        state={filteredBy(bins("north"))}
        server={SERVER}
        filterValues={listOf("east", "west")}
        onFiltersChange={onFiltersChange}
      />,
    );

    const group = await openBins(user);
    expect(listed(group)).toEqual(["north", "east", "west"]);
    await user.click(within(group).getByRole("checkbox", { name: "north" }));
    expect(onFiltersChange).toHaveBeenLastCalledWith([]);
  });

  it("offers no menu without a list or a range", () => {
    render(<DataTable {...props} server={SERVER} />);

    expect(filtersMenu()).not.toBeInTheDocument();
  });

  it("offers only the range section beside a column with no list", () => {
    render(<DataTable {...props} columns={RANGED} server={SERVER} />);
    toggleDetails(filterLabels!.panel, true);

    expect(
      screen.getByText(filterLabels!.control("Quantity")),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(filterLabels!.control("Bin")),
    ).not.toBeInTheDocument();
  });

  it("still clears a filter on a column with no list, from its chip", async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    render(
      <DataTable
        {...props}
        state={filteredBy(bins("north"))}
        server={SERVER}
        onFiltersChange={onFiltersChange}
        onHiddenColumnsChange={vi.fn()}
      />,
    );
    expect(filtersMenu()).not.toBeInTheDocument();

    await user.click(button(filterLabels!.clearValues("Bin", ["north"])));

    expect(onFiltersChange).toHaveBeenLastCalledWith([]);
    expect(
      screen.getByText(englishTableLabels.columnVisibility!).closest("summary"),
    ).toHaveFocus();
  });

  it("moves focus to the search box when a cleared chip leaves no menu", async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        {...props}
        state={filteredBy(bins("north"))}
        server={SERVER}
        search={<input aria-label="Search" />}
      />,
    );

    await user.click(button(filterLabels!.clearValues("Bin", ["north"])));

    expect(screen.getByRole("textbox", { name: "Search" })).toHaveFocus();
  });

  it("shows a chip in a table with no menu and no search box", () => {
    render(
      <DataTable
        {...props}
        state={filteredBy(bins("north"))}
        server={SERVER}
      />,
    );

    expect(document.querySelector("details")).toBeNull();
    expect(
      button(filterLabels!.clearValues("Bin", ["north"])),
    ).toBeInTheDocument();
  });

  it("puts a list above the values in the rows without the prop", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <DataTable {...props} filterValues={listOf("east", "west")} />,
    );
    const group = await openBins(user);
    expect(listed(group)).toEqual(["east", "west"]);

    rerender(<DataTable {...props} />);
    expect(listed(group)).toEqual(["north", "south"]);
  });

  it("keeps an open menu when the rows go empty without the prop", () => {
    const { rerender } = render(<DataTable {...props} />);
    toggleDetails(filterLabels!.panel, true);
    const menu = filtersMenu()!.closest("details");

    rerender(<DataTable {...props} rows={[]} />);

    expect(filtersMenu()!.closest("details")).toBe(menu);
    expect(screen.getByText(filterLabels!.control("Bin"))).toBeInTheDocument();
  });

  it("keeps the section for an empty list, with a chosen value in it", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <DataTable {...props} server={SERVER} filterValues={listOf()} />,
    );
    const group = await openBins(user);
    expect(listed(group)).toEqual([]);

    rerender(
      <DataTable
        {...props}
        state={filteredBy(bins("north"))}
        server={SERVER}
        filterValues={listOf()}
      />,
    );
    expect(listed(group)).toEqual(["north"]);
  });
});

describe("DataTable when a server page fails", () => {
  const retryButton = () => button(englishTableLabels.retry);

  /** A table with a search box, a column menu, a chip and a way to retry. */
  const table = (extra?: Partial<DataTableProps<Part, PartId>>) =>
    at(NARROWED, {
      search: <input aria-label="Search" />,
      onHiddenColumnsChange: vi.fn(),
      onRetry: vi.fn(),
      filterValues: listOf("north"),
      ...extra,
    });

  it.each([
    ["a page control", () => button(pagination.nextPage)],
    ["the page size", () => screen.getByRole("combobox")],
    ["a sort button", () => button("Quantity")],
  ])("moves focus from %s to Retry", (_, held) => {
    const { rerender } = render(table());
    held().focus();

    rerender(table({ errorMessage: "Down" }));

    expect(retryButton()).toHaveFocus();
  });

  it.each([
    ["the search box", () => screen.getByRole("textbox", { name: "Search" })],
    ["an open menu", () => screen.getByRole("checkbox", { name: "Bin" })],
    ["a chip", () => button(filterLabels!.clearValues("Bin", ["north"]))],
    ["the body", () => document.body],
  ])("leaves focus on %s", (_, held) => {
    const { rerender } = render(table());
    toggleDetails(englishTableLabels.columnVisibility!, true);
    const node = held();
    node.focus();

    rerender(table({ errorMessage: "Down" }));

    expect(node).toBe(document.activeElement);
  });

  it("leaves focus to the browser without a way to retry", () => {
    const { rerender } = render(table({ onRetry: undefined }));
    button(pagination.nextPage).focus();

    rerender(table({ onRetry: undefined, errorMessage: "Down" }));

    expect(document.body).toHaveFocus();
  });

  it("forgets a focus lost to another view before the failure", () => {
    const { rerender } = render(table());
    button(pagination.nextPage).focus();

    rerender(table({ server: { ...FIRST, rowCount: 0 }, rows: [] }));
    rerender(table({ errorMessage: "Down" }));

    expect(document.body).toHaveFocus();
  });

  it("keeps the menus and the chip mounted beside the error", () => {
    const { rerender } = render(table());
    toggleDetails(filterLabels!.panel, true);
    const menu = filtersMenu()!.closest("details");
    const chip = button(filterLabels!.clearValues("Bin", ["north"]));

    rerender(table({ errorMessage: "Down" }));

    expect(filtersMenu()!.closest("details")).toBe(menu);
    expect(button(filterLabels!.clearValues("Bin", ["north"]))).toBe(chip);
  });

  it("moves no focus without the prop", () => {
    const client = { server: undefined };
    const { rerender } = render(table(client));
    screen.getByRole("combobox").focus();

    rerender(table({ ...client, errorMessage: "Down" }));

    expect(document.body).toHaveFocus();
  });
});
