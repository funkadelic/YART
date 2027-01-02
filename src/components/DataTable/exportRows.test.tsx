import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { SYNC_SORT_ROWS } from "../../hooks/useSortedRows";
import { columns } from "./column";
import { DataTable, type DataTableProps } from "./DataTable";
import { rowsToCsv } from "./exportRows";
import { DEFAULT_TABLE_STATE } from "./tableState";

/** A row type the application never has. */
interface Part {
  sku: string;
  bin: string | null;
  qty: number;
}

type PartId = "bin" | "qty" | "sku";

const builder = columns<Part>(collatorFor("en-US"));

const COLUMNS = [
  builder.key("sku", { label: "SKU" }),
  builder.key("bin", { label: "Bin", filter: "values" }),
  builder.key("qty", {
    label: "Quantity",
    numeric: true,
    renderCell: (value) => `${value} pcs`,
  }),
];

/** One part, with only the field under test stated. */
const part = (fields: Partial<Part>): Part => ({
  sku: "a",
  bin: "north",
  qty: 1,
  ...fields,
});

/** The file's only data line, for one part. */
const lineFor = (fields: Partial<Part>) =>
  rowsToCsv([part(fields)], COLUMNS)
    .split("\r\n")
    .slice(1)
    .join("\r\n");

describe("rowsToCsv", () => {
  it("writes the labels and then each row's own values, not its cells", () => {
    expect(rowsToCsv([part({}), part({ sku: "b", qty: 1200 })], COLUMNS)).toBe(
      "SKU,Bin,Quantity\r\na,north,1\r\nb,north,1200\r\n",
    );
  });

  it("leaves a missing value empty", () => {
    expect(lineFor({ bin: null })).toBe("a,,1\r\n");
  });

  it.each([
    ["a,b", '"a,b"'],
    ['5" pipe', '"5"" pipe"'],
    ["two\nlines", '"two\nlines"'],
  ])("quotes %j", (sku, field) => {
    expect(lineFor({ sku })).toBe(`${field},north,1\r\n`);
  });

  it.each([
    "=1+1",
    "+1",
    "-1",
    "@SUM(A1)",
    "\t=1",
    "  =1",
    "＝1",
    "＋1",
    "－1",
    "＠A1",
  ])("keeps a spreadsheet from running the text %j", (sku) => {
    expect(lineFor({ sku })).toBe(`'${sku},north,1\r\n`);
  });

  it.each([
    ["x;=1+1", "x;'=1+1"],
    ["x; =1+1;@A1", "x; '=1+1;'@A1"],
    ['x;"=1+1', `"x;""'=1+1"`],
    ["x\n=1+1", `"x\n'=1+1"`],
  ])("escapes a formula past a semicolon or line break in %j", (sku, field) => {
    expect(lineFor({ sku })).toBe(`${field},north,1\r\n`);
  });

  it("leaves a plain semicolon list alone", () => {
    expect(lineFor({ sku: "a; b-c" })).toBe("a; b-c,north,1\r\n");
  });

  it("quotes text it has escaped", () => {
    expect(lineFor({ sku: '=HYPERLINK("x","y")' })).toBe(
      `"'=HYPERLINK(""x"",""y"")",north,1\r\n`,
    );
  });

  it.each(["\r=1", "\n=1"])("escapes and quotes %j", (sku) => {
    expect(lineFor({ sku })).toBe(`"'${sku[0]}'=1",north,1\r\n`);
  });

  it("leaves a negative number a number", () => {
    expect(lineFor({ qty: -5 })).toBe("a,north,-5\r\n");
    const col = columns<Part>(collatorFor("en-US"));
    const big = col.accessor("big", () => -5n, { label: "Big" });
    expect(rowsToCsv([part({})], [big])).toBe("Big\r\n-5\r\n");
  });

  it("escapes a label too", () => {
    const col = columns<Part>(collatorFor("en-US"));
    expect(rowsToCsv([], [col.key("sku", { label: "=SKU" })])).toBe(
      "'=SKU\r\n",
    );
  });

  it("takes a column's own export value, given its value and row", () => {
    const col = columns<Part>(collatorFor("en-US"));
    const total = col.key("qty", {
      label: "Total",
      exportValue: (qty, { sku }) => `${sku}: ${qty}`,
    });
    expect(rowsToCsv([part({})], [total])).toBe("Total\r\na: 1\r\n");
  });

  it("leaves out a hand-built column with no export value", () => {
    const bare = {
      id: "bare",
      label: "Bare",
      renderCell: () => "cell",
      compare: () => 0,
    };
    expect(rowsToCsv([part({})], [bare, ...COLUMNS.slice(0, 1)])).toBe(
      "SKU\r\na\r\n",
    );
  });
});

const props = {
  rows: [
    part({ sku: "a", qty: 1 }),
    part({ sku: "b", bin: "south", qty: 2 }),
    part({ sku: "c", qty: 3 }),
  ],
  columns: COLUMNS,
  getRowId: ({ sku }: Part) => sku,
  state: DEFAULT_TABLE_STATE,
  onSortChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  exportFileName: "parts.csv",
  loading: false,
  datasetReady: true,
  errorMessage: null,
  labels: englishTableLabels,
} satisfies DataTableProps<Part, PartId>;

const button = () => screen.getByRole("button", { name: "Download CSV" });

describe("the download button", () => {
  const createObjectURL = vi.fn<(file: Blob) => string>(() => "blob:parts");
  const revokeObjectURL = vi.fn();
  /** The name and address of each link the table clicked. */
  const saved: { name: string; href: string }[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    saved.length = 0;
    // A subclass, so the real URL never carries the stubs.
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = createObjectURL;
        static override revokeObjectURL = revokeObjectURL;
      },
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, href: this.href });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
  });

  it("saves every matching row, past the page, sorted, in the shown columns", async () => {
    render(
      <DataTable
        {...props}
        state={{
          ...DEFAULT_TABLE_STATE,
          pageSize: 1,
          sortColumnId: "qty",
          sortDirection: "desc",
          hiddenColumnIds: ["bin"],
          filters: [{ columnId: "bin", type: "values", values: ["north"] }],
        }}
      />,
    );
    expect(screen.getAllByRole("row")).toHaveLength(2);

    fireEvent.click(button());

    expect(saved).toEqual([{ name: "parts.csv", href: "blob:parts" }]);
    const file = createObjectURL.mock.calls[0]![0];
    vi.useRealTimers();
    const bytes = new Uint8Array(
      await new Promise<ArrayBuffer>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.readAsArrayBuffer(file);
      }),
    );
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes)).toBe(
      "SKU,Quantity\r\nc,3\r\na,1\r\n",
    );
  });

  it("releases the file only after the browser has had time to save it", () => {
    render(<DataTable {...props} />);
    fireEvent.click(button());
    vi.advanceTimersByTime(10_000);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:parts");
  });

  it.each([
    ["no row matches", { rows: [] }],
    ["the request failed", { errorMessage: "offline" }],
    ["new rows are on their way", { loading: true }],
    [
      "no shown column has a value to save",
      { columns: COLUMNS.map((c) => ({ ...c, exportValue: undefined })) },
    ],
  ])("is disabled but focusable when %s", (_when, change) => {
    render(<DataTable {...props} {...change} />);
    expect(button()).toHaveAttribute("aria-disabled", "true");
    button().focus();
    expect(button()).toHaveFocus();

    fireEvent.click(button());
    expect(saved).toEqual([]);
  });

  it("waits for a sort across frames, which still shows the last filter's rows", () => {
    const many = Array.from({ length: SYNC_SORT_ROWS + 1 }, (_, i) =>
      part({ sku: String(i), bin: "south", qty: i }),
    );
    const rows = [part({ sku: "n" }), ...many];
    /** The table sorted by quantity, filtered to one bin. */
    const table = (bin: string) => (
      <DataTable
        {...props}
        rows={rows}
        state={{
          ...DEFAULT_TABLE_STATE,
          sortColumnId: "qty",
          sortDirection: "asc",
          filters: [{ columnId: "bin", type: "values", values: [bin] }],
        }}
      />
    );
    const view = render(table("north"));
    expect(button()).toHaveAttribute("aria-disabled", "false");

    view.rerender(table("south"));

    expect(screen.getByRole("cell", { name: "north" })).toBeInTheDocument();
    fireEvent.click(button());
    expect(saved).toEqual([]);
  });

  it.each([
    ["no file name", { exportFileName: undefined }],
    ["no label", { labels: { ...englishTableLabels, exportRows: undefined } }],
    ["no rows yet", { datasetReady: false }],
    [
      "one page from a server",
      { server: { rowCount: 30, page: 1, pageSize: 10 } },
    ],
  ])("is absent with %s", (_when, change) => {
    render(<DataTable {...props} {...change} />);
    expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
  });
});
