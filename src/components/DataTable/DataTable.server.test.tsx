import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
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
    expect(serverView(server, asked, true)).toEqual(expected);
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
