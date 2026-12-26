import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { columns } from "./column";
import { DataTable, type DataTableProps } from "./DataTable";
import {
  applyTableAction,
  DEFAULT_TABLE_STATE,
  type TableState,
} from "./tableState";

/** A row with ties in its first column. */
interface Part {
  sku: string;
  bin: string;
  qty: number;
  cost: number;
}

type PartId = "bin" | "cost" | "qty" | "sku";

const builder = columns<Part>(collatorFor("en-US"));

const COLUMNS = [
  builder.key("bin", { label: "Bin" }),
  builder.key("qty", { label: "Quantity", numeric: true }),
  builder.key("cost", { label: "Cost", numeric: true }),
  builder.key("sku", { label: "SKU" }),
];

const PARTS: readonly Part[] = [
  { sku: "a", bin: "north", qty: 1, cost: 9 },
  { sku: "b", bin: "south", qty: 2, cost: 8 },
  { sku: "c", bin: "north", qty: 3, cost: 7 },
];

/** Bin ascending, then quantity descending. */
const TWO: TableState<PartId> = {
  ...DEFAULT_TABLE_STATE,
  sortColumnId: "bin",
  sortDirection: "asc",
  thenSortBy: [{ columnId: "qty", direction: "desc" }],
};

const props = {
  rows: PARTS,
  columns: COLUMNS,
  getRowId: (part: Part) => part.sku,
  state: TWO,
  onSortChange: vi.fn(),
  onSortsChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  loading: false,
  datasetReady: true,
  errorMessage: null,
  labels: englishTableLabels,
} satisfies DataTableProps<Part, PartId>;

/** The table as a container would run it. */
function Harness({
  initial = DEFAULT_TABLE_STATE,
  ...override
}: Partial<DataTableProps<Part, PartId>> & {
  readonly initial?: TableState<PartId>;
}) {
  const [state, setState] = useState(initial);
  return (
    <DataTable
      {...props}
      {...override}
      state={state}
      onSortsChange={(sorts) =>
        setState((s) => applyTableAction(s, { type: "sorts", sorts }))
      }
    />
  );
}

/** Opens the panel and returns a user for it, once the toggle lands. */
const open = async () => {
  const user = userEvent.setup({ delay: null });
  await user.click(screen.getByText("Sort", { selector: "summary" }));
  await screen.findByRole("group", { name: "Sort" });
  return user;
};

/** One row's column or direction select. */
const select = (kind: "column" | "direction", position: number) =>
  screen.getByRole<HTMLSelectElement>("combobox", {
    name: `Sort ${kind} ${position}`,
  });

/** Every row's two chosen values. */
const chosen = () =>
  within(screen.getByRole("group", { name: "Sort" }))
    .getAllByRole<HTMLSelectElement>("combobox")
    .map((box) => box.value);

/** The choices a select offers, as the reader sees them. */
const offered = (box: HTMLSelectElement) =>
  [...box.options].map((option) => option.text);

/** The part numbers on screen, in order. */
const skus = () =>
  [...document.querySelectorAll("tbody tr")].map(
    (row) => row.lastElementChild!.textContent,
  );

describe("SortPanel", () => {
  it.each([
    ["the handler", { onSortsChange: undefined }],
    ["the labels", { labels: { ...englishTableLabels, sorts: undefined } }],
  ])("is absent without %s", (_missing, override) => {
    const { container } = render(<DataTable {...props} {...override} />);

    expect(container.querySelector("details")).toBeNull();
    // Two live regions, the scroller and the page controls.
    expect(container.children).toHaveLength(4);
  });

  it("waits for the rows", () => {
    const { container } = render(<DataTable {...props} datasetReady={false} />);

    expect(container.querySelector("details")).toBeNull();
  });

  it("sits after the column control and before the filters", () => {
    const filtering = columns<Part>(collatorFor("en-US"));
    render(
      <DataTable
        {...props}
        columns={[
          filtering.key("bin", { label: "Bin", filter: "values" }),
          filtering.key("qty", { label: "Quantity" }),
          filtering.key("cost", { label: "Cost" }),
          filtering.key("sku", { label: "SKU" }),
        ]}
        onHiddenColumnsChange={vi.fn()}
        onFiltersChange={vi.fn()}
      />,
    );

    expect(
      [...document.querySelectorAll("summary")].map((s) => s.textContent),
    ).toEqual(["Columns", "Sort", "Filter by Bin"]);
  });

  it("shows a row per sort and one empty row after them", async () => {
    render(<DataTable {...props} />);

    expect(screen.queryByRole("combobox", { name: /^Sort/ })).toBeNull();
    await open();

    expect(chosen()).toEqual(["bin", "asc", "qty", "desc", "", "asc"]);
    expect(select("direction", 3)).toBeDisabled();
    expect(select("direction", 1)).toBeEnabled();
    expect(offered(select("direction", 1))).toEqual([
      "Ascending",
      "Descending",
    ]);
  });

  it("leaves out the columns other rows have chosen", async () => {
    render(<DataTable {...props} />);
    await open();

    expect(offered(select("column", 1))).toEqual([
      "None",
      "Bin",
      "Cost",
      "SKU",
    ]);
    expect(offered(select("column", 3))).toEqual(["None", "Cost", "SKU"]);
  });

  it("adds a sort from the empty row, up to three", async () => {
    render(<Harness />);
    const user = await open();

    expect(chosen()).toEqual(["", "asc"]);
    await user.selectOptions(select("column", 1), "bin");
    await user.selectOptions(select("column", 2), "qty");
    await user.selectOptions(select("direction", 2), "desc");
    expect(skus()).toEqual(["c", "a", "b"]);
    await user.selectOptions(select("column", 3), "cost");

    expect(chosen()).toEqual(["bin", "asc", "qty", "desc", "cost", "asc"]);
  });

  it("changes a row's column and keeps its direction and the focus", async () => {
    render(<Harness initial={TWO} />);
    const user = await open();

    await user.selectOptions(select("column", 2), "cost");

    expect(chosen().slice(0, 4)).toEqual(["bin", "asc", "cost", "desc"]);
    expect(select("column", 2)).toHaveFocus();
  });

  it("removes the last row on None, and no row before it", async () => {
    render(<Harness initial={TWO} />);
    const user = await open();
    /** The None choice of a row's column select. */
    const none = (position: number) => select("column", position).options[0];

    expect(none(1)).toBeDisabled();
    expect(none(2)).toBeEnabled();
    await user.selectOptions(select("column", 2), "");

    expect(chosen()).toEqual(["bin", "asc", "", "asc"]);
    expect(select("column", 2)).toHaveFocus();
    expect(none(1)).toBeEnabled();

    await user.selectOptions(select("column", 1), "");
    expect(chosen()).toEqual(["", "asc"]);
    expect(skus()).toEqual(["a", "b", "c"]);
  });

  it("offers no empty row once every column sorts", async () => {
    render(<DataTable {...props} columns={COLUMNS.slice(0, 2)} />);
    await open();

    expect(chosen()).toEqual(["bin", "asc", "qty", "desc"]);
  });

  it("names a sort on a hidden column", async () => {
    render(
      <DataTable {...props} state={{ ...TWO, hiddenColumnIds: ["qty"] }} />,
    );
    await open();

    expect(select("column", 2)).toHaveDisplayValue("Quantity");
  });

  it("stays open with its focus through an empty result, a refetch and a failure", async () => {
    const { rerender } = render(<DataTable {...props} />);
    await open();
    select("column", 2).focus();
    const focused = select("column", 2);

    for (const change of [
      { rows: [] },
      { loading: true },
      { errorMessage: "Down" },
      {},
    ]) {
      rerender(<DataTable {...props} {...change} />);
      expect(focused).toHaveFocus();
      expect(chosen().slice(0, 4)).toEqual(["bin", "asc", "qty", "desc"]);
    }
  });
});
