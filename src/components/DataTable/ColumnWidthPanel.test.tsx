import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { layOutHeader } from "../../test/headerCells";
import { setNarrow } from "../../test/matchMediaStub";
import { resize } from "../../test/resizeObserverStub";
import { columns } from "./column";
import type { ColumnWidths } from "./columnWidths";
import { DataTable } from "./DataTable";
import styles from "./DataTable.module.scss";
import { DEFAULT_TABLE_STATE } from "./tableState";

/** A row type the application never has. */
interface Part {
  sku: string;
  bin: string;
  qty: number;
}

type PartId = "sku" | "bin" | "qty";

const builder = columns<Part>(collatorFor("en-US"));

const COLUMNS = [
  builder.key("sku", { label: "SKU" }),
  builder.key("bin", { label: "Bin" }),
  builder.key("qty", { label: "Quantity" }),
];

const PARTS: readonly Part[] = [{ sku: "a", bin: "north", qty: 1 }];

/** Widths holding one saved size for the other layout. */
const SAVED: ColumnWidths<PartId> = {
  wide: [],
  narrow: [{ columnId: "bin", size: 200 }],
};

/** The props every case shares, over a spied width handler. */
const propsWith = (
  columnWidths?: ColumnWidths<PartId>,
  hiddenColumnIds: readonly PartId[] = [],
) => ({
  rows: PARTS,
  columns: COLUMNS,
  getRowId: (part: Part) => part.sku,
  state: { ...DEFAULT_TABLE_STATE, hiddenColumnIds },
  onSortChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  columnWidths,
  onColumnWidthsChange: vi.fn(),
  loading: false,
  datasetReady: true,
  errorMessage: null,
  labels: englishTableLabels,
});

/** Opens the panel and returns its group, once the toggle lands. */
const open = async () => {
  const user = userEvent.setup({ delay: null });
  await user.click(screen.getByText("Column widths"));
  await screen.findByRole("group", { name: "Column widths" });
  return user;
};

/** One column's slider. */
const slider = (column: string) =>
  screen.getByRole<HTMLInputElement>("slider", { name: `Width of ${column}` });

/** Moves a column's slider, as a drag or a key press would. */
const slide = (column: string, value: number) =>
  fireEvent.change(slider(column), { target: { value: String(value) } });

/** Every slider's value, in order. */
const values = () =>
  screen.getAllByRole<HTMLInputElement>("slider").map((input) => input.value);

/** The reset button. */
const resetButton = () =>
  screen.getByRole("button", { name: "Reset column widths" });

describe("ColumnWidthPanel", () => {
  it.each([
    ["without the handler", { onColumnWidthsChange: undefined }],
    [
      "without the labels",
      { labels: { ...englishTableLabels, columnWidths: undefined } },
    ],
  ])("renders nothing extra %s", (_label, override) => {
    const { container } = render(<DataTable {...propsWith()} {...override} />);

    expect(container.querySelector("details")).toBeNull();
    expect(screen.getByRole("table").parentElement).not.toHaveClass(
      styles.resizable!,
    );
    // Two live regions, the scroller and the page controls.
    expect(container.children).toHaveLength(4);
  });

  it("holds one slider per visible column, once opened", async () => {
    layOutHeader([400, 300]);
    render(<DataTable {...propsWith(undefined, ["bin"])} />);

    expect(screen.queryByRole("slider")).toBeNull();

    await open();

    expect(screen.getAllByRole("slider")).toHaveLength(2);
    expect(slider("SKU")).toBeVisible();
    expect(slider("Quantity")).toBeVisible();
    expect(screen.getByRole("table").parentElement).toHaveClass(
      styles.resizable!,
    );
  });

  it("states each slider's share and how far it goes", async () => {
    layOutHeader([400, 300, 300]);
    render(<DataTable {...propsWith()} />);

    await open();

    // 6rem of 1000px is 9.6 percent, on either side of the trade.
    expect(slider("SKU")).toHaveAttribute("min", "10");
    expect(slider("SKU")).toHaveAttribute("max", "60");
    expect(slider("SKU")).toHaveAttribute("step", "1");
    expect(slider("SKU")).toHaveValue("40");
    expect(slider("SKU")).toHaveAttribute("aria-valuetext", "40 percent");
  });

  it("moves width from the next column, in one report", async () => {
    layOutHeader([400, 300, 300]);
    const props = propsWith(SAVED);
    render(<DataTable {...props} />);

    await open();
    slide("SKU", 50);

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [
        { columnId: "sku", share: 50 },
        { columnId: "bin", share: 20 },
        { columnId: "qty", share: 30 },
      ],
      narrow: SAVED.narrow,
    });
  });

  it("trades the last column with the one before it", async () => {
    layOutHeader([400, 300, 300]);
    const props = propsWith();
    render(<DataTable {...props} />);

    await open();
    slide("Quantity", 40);

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [
        { columnId: "sku", share: 40 },
        { columnId: "bin", share: 20 },
        { columnId: "qty", share: 40 },
      ],
      narrow: [],
    });
  });

  it("only grows a column already under the minimum", async () => {
    layOutHeader([50, 500, 450]);
    render(<DataTable {...propsWith()} />);

    await open();

    expect(slider("SKU")).toHaveAttribute("min", "5");
    expect(slider("SKU")).toHaveAttribute("max", "45");
    expect(slider("SKU")).toHaveValue("5");
  });

  it("never puts a slider's maximum under its minimum", async () => {
    layOutHeader([92, 50, 858]);
    render(<DataTable {...propsWith()} />);

    await open();

    expect(slider("SKU")).toHaveAttribute("min", "10");
    expect(slider("SKU")).toHaveAttribute("max", "10");
  });

  it("offers only the reset with one column visible", async () => {
    layOutHeader([1000]);
    render(<DataTable {...propsWith(undefined, ["bin", "qty"])} />);

    await open();

    expect(screen.queryByRole("slider")).toBeNull();
    expect(resetButton()).toBeEnabled();
  });

  it("reports a resize on the scale a hidden column's share is kept in", async () => {
    layOutHeader([400, 300]);
    const props = propsWith(
      {
        wide: [
          { columnId: "sku", share: 40 },
          { columnId: "bin", share: 20 },
          { columnId: "qty", share: 40 },
        ],
        narrow: [],
      },
      ["bin"],
    );
    render(<DataTable {...props} />);

    await open();
    slide("SKU", 60);

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [
        { columnId: "bin", share: 20 },
        { columnId: "sku", share: 48 },
        { columnId: "qty", share: 32 },
      ],
      narrow: [],
    });
  });

  it.each([
    ["wide", false],
    ["narrow", true],
  ] as const)(
    "resets the %s widths alone, keeping focus",
    async (layout, narrow) => {
      setNarrow(narrow);
      layOutHeader([400, 300, 300]);
      const saved: ColumnWidths<PartId> = {
        wide: [{ columnId: "sku", share: 50 }],
        narrow: [{ columnId: "bin", size: 200 }],
      };
      const props = propsWith(saved);
      render(<DataTable {...props} />);

      const user = await open();
      await user.click(resetButton());

      expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
        ...saved,
        [layout]: [],
      });
      expect(resetButton()).toHaveFocus();
    },
  );

  it("follows new widths, and measures again when a cell resizes", async () => {
    layOutHeader([400, 300, 300]);
    const props = propsWith();
    const { rerender } = render(<DataTable {...props} />);

    await open();
    rerender(
      <DataTable
        {...props}
        columnWidths={{
          wide: [
            { columnId: "sku", share: 20 },
            { columnId: "bin", share: 40 },
            { columnId: "qty", share: 40 },
          ],
          narrow: [],
        }}
      />,
    );
    expect(values()).toEqual(["20", "40", "40"]);

    rerender(<DataTable {...props} />);
    layOutHeader([200, 400, 400]);
    resize(screen.getAllByRole("columnheader")[0]!);

    expect(values()).toEqual(["20", "40", "40"]);

    layOutHeader([500, 300, 200]);
    resize(screen.getAllByRole("columnheader")[2]!);

    expect(values()).toEqual(["50", "30", "20"]);
  });

  it("measures again after the table is hidden and shown", async () => {
    layOutHeader([400, 300, 300]);
    const props = propsWith();
    const view = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <DataTable {...props} />
      </Activity>
    );
    const { rerender } = render(view("visible"));

    await open();
    rerender(view("hidden"));
    layOutHeader([500, 300, 200]);
    rerender(view("visible"));

    expect(values()).toEqual(["50", "30", "20"]);
  });

  it("stays open and keeps focus through an empty result, a refetch and a failure", async () => {
    layOutHeader([400, 300, 300]);
    const props = propsWith();
    const { rerender } = render(<DataTable {...props} />);

    await open();
    const reset = resetButton();
    act(() => reset.focus());

    for (const view of [
      { rows: [] },
      { rows: [], loading: true },
      { errorMessage: "The part data could not be downloaded." },
    ]) {
      rerender(<DataTable {...props} {...view} />);
      expect(reset).toBeVisible();
      expect(reset).toHaveFocus();
      expect(screen.queryByRole("slider")).toBeNull();
    }

    layOutHeader([500, 300, 200]);
    rerender(<DataTable {...props} />);

    expect(reset).toHaveFocus();
    expect(values()).toEqual(["50", "30", "20"]);
  });

  it("is not there before the dataset arrives", () => {
    render(<DataTable {...propsWith()} datasetReady={false} />);

    expect(screen.queryByText("Column widths")).toBeNull();
  });

  it("measures once without ResizeObserver", async () => {
    vi.stubGlobal("ResizeObserver", undefined);
    layOutHeader([400, 300, 300]);
    render(<DataTable {...propsWith()} />);

    await open();

    expect(values()).toEqual(["40", "30", "30"]);
  });

  it("offers no slider over a table with no layout", async () => {
    const props = propsWith();
    render(<DataTable {...props} />);

    await open();

    expect(screen.queryByRole("slider")).toBeNull();
    expect(props.onColumnWidthsChange).not.toHaveBeenCalled();
  });
});

describe("a column missing from the table for now", () => {
  /** Widths naming a column the table is not given. */
  const saved: ColumnWidths<PartId> = {
    wide: [
      { columnId: "sku", share: 40 },
      { columnId: "bin", share: 20 },
      { columnId: "qty", share: 40 },
    ],
    narrow: [
      { columnId: "sku", size: 200 },
      { columnId: "bin", size: 300 },
    ],
  };

  /** Props for a table without the Bin column. */
  const withoutBin = () => ({
    ...propsWith(saved),
    columns: [COLUMNS[0]!, COLUMNS[2]!],
  });

  it("keeps its share when another is resized", async () => {
    layOutHeader([400, 300]);
    const props = withoutBin();
    render(<DataTable {...props} />);

    await open();
    slide("SKU", 60);

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [
        { columnId: "bin", share: 20 },
        { columnId: "sku", share: 48 },
        { columnId: "qty", share: 32 },
      ],
      narrow: saved.narrow,
    });
  });

  it("keeps its size when another is resized", async () => {
    setNarrow(true);
    layOutHeader([120, 140]);
    const props = withoutBin();
    render(<DataTable {...props} />);

    await open();
    slide("Quantity", 300);

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [saved.wide[0], saved.wide[2], saved.wide[1]],
      narrow: [...saved.narrow, { columnId: "qty", size: 300 }],
    });
  });

  it("loses only the widths of the layout that is reset", async () => {
    layOutHeader([400, 300]);
    const props = withoutBin();
    render(<DataTable {...props} />);

    const user = await open();
    await user.click(resetButton());

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [],
      narrow: saved.narrow,
    });
  });
});

describe("ColumnWidthPanel on a narrow screen", () => {
  /** Narrow props with the first column pinned. */
  const pinnedProps = (columnWidths?: ColumnWidths<PartId>) => {
    setNarrow(true);
    return { ...propsWith(columnWidths), pinFirstColumn: true };
  };

  /** The size asked for on a column's header button. */
  const buttonMinimum = (column: string) =>
    screen.getByRole("button", { name: column }).style.minInlineSize;

  it("states each slider's pixels, leaving the pinned column out", async () => {
    layOutHeader([120, 89.5, 140]);
    render(<DataTable {...pinnedProps()} />);

    await open();

    expect(screen.getAllByRole("slider")).toHaveLength(2);
    expect(slider("Bin")).toHaveAttribute("min", "90");
    expect(slider("Bin")).toHaveAttribute("max", "480");
    expect(slider("Bin")).toHaveAttribute("step", "8");
    expect(slider("Bin")).toHaveValue("90");
    expect(slider("Bin")).toHaveAttribute("aria-valuetext", "90 pixels");
  });

  it("measures a column without its own saved size", async () => {
    layOutHeader([120, 90, 140], { grows: true });
    render(
      <DataTable
        {...pinnedProps({
          wide: [],
          narrow: [{ columnId: "bin", size: 240 }],
        })}
      />,
    );

    await open();

    // Eight pixel steps down from the saved size, stopping short of 90.
    expect(slider("Bin")).toHaveAttribute("min", "96");
    expect(slider("Bin")).toHaveValue("240");
    expect(slider("Bin")).toHaveAttribute("aria-valuetext", "240 pixels");
    expect(buttonMinimum("Bin")).toContain("240px");
  });

  it("reaches as far as a column or a saved size already does", async () => {
    layOutHeader([120, 600, 140]);
    render(
      <DataTable
        {...pinnedProps({
          wide: [],
          narrow: [{ columnId: "qty", size: 900 }],
        })}
      />,
    );

    await open();

    expect(slider("Bin")).toHaveAttribute("min", "600");
    expect(slider("Bin")).toHaveAttribute("max", "600");
    expect(slider("Quantity")).toHaveAttribute("max", "900");
    expect(slider("Quantity")).toHaveValue("900");
    expect(slider("Quantity")).toHaveAttribute("aria-valuetext", "900 pixels");
  });

  it("keeps a slider's end while a size above the usual one shrinks", async () => {
    layOutHeader([120, 90, 140]);
    const props = pinnedProps({
      wide: [],
      narrow: [{ columnId: "qty", size: 900 }],
    });
    const { rerender } = render(<DataTable {...props} />);

    await open();
    for (const size of [892, 500, 900]) {
      slide("Quantity", size);
      expect(props.onColumnWidthsChange).toHaveBeenLastCalledWith({
        wide: [],
        narrow: [{ columnId: "qty", size }],
      });
      rerender(
        <DataTable
          {...props}
          columnWidths={{ wide: [], narrow: [{ columnId: "qty", size }] }}
        />,
      );

      expect(slider("Quantity")).toHaveAttribute("max", "900");
      expect(slider("Quantity")).toHaveValue(String(size));
    }
    expect(slider("Bin")).toHaveAttribute("max", "480");
  });

  it("reports one size replaced or added, keeping the rest", async () => {
    layOutHeader([120, 90, 140]);
    const saved: ColumnWidths<PartId> = {
      wide: [{ columnId: "sku", share: 50 }],
      narrow: [{ columnId: "bin", size: 200 }],
    };
    const props = pinnedProps(saved);
    render(<DataTable {...props} />);

    await open();
    slide("Quantity", 300);

    expect(props.onColumnWidthsChange).toHaveBeenLastCalledWith({
      wide: saved.wide,
      narrow: [...saved.narrow, { columnId: "qty", size: 300 }],
    });

    slide("Bin", 104);

    expect(props.onColumnWidthsChange).toHaveBeenLastCalledWith({
      wide: saved.wide,
      narrow: [{ columnId: "bin", size: 104 }],
    });
  });

  it("measures again when other rows come on screen", async () => {
    layOutHeader([120, 280, 140], { grows: true });
    const props = pinnedProps({
      wide: [],
      narrow: [{ columnId: "bin", size: 300 }],
    });
    const { rerender } = render(<DataTable {...props} />);

    await open();
    expect(slider("Bin")).toHaveAttribute("min", "284");

    // The size holds the cell, so shorter rows resize nothing.
    layOutHeader([120, 100, 140], { grows: true });
    rerender(<DataTable {...props} rows={[{ sku: "b", bin: "s", qty: 2 }]} />);

    expect(slider("Bin")).toHaveAttribute("min", "100");
  });

  it("measures again when a header changes language", async () => {
    layOutHeader([120, 280, 140], { grows: true });
    const props = pinnedProps({
      wide: [],
      narrow: [{ columnId: "bin", size: 300 }],
    });
    const { rerender } = render(<DataTable {...props} />);
    await open();

    layOutHeader([120, 100, 140], { grows: true });
    const relabeled = COLUMNS.map((column) =>
      column.id === "bin" ? { ...column, label: "Bac" } : column,
    );
    rerender(<DataTable {...props} columns={relabeled} />);

    expect(slider("Bac")).toHaveAttribute("min", "100");
  });

  it("gives the first column a slider when nothing is pinned", async () => {
    setNarrow(true);
    layOutHeader([120, 90, 140]);
    render(<DataTable {...propsWith()} />);

    await open();

    expect(slider("SKU")).toHaveAttribute("min", "120");
    expect(screen.getAllByRole("slider")).toHaveLength(3);
  });

  it("offers only the reset with the pinned column alone", async () => {
    setNarrow(true);
    layOutHeader([120]);
    render(
      <DataTable {...propsWith(undefined, ["bin", "qty"])} pinFirstColumn />,
    );

    await open();

    expect(screen.queryByRole("slider")).toBeNull();
    expect(resetButton()).toBeEnabled();
  });

  it("stays open and keeps focus when the layout changes", async () => {
    layOutHeader([120, 90, 140]);
    render(<DataTable {...propsWith()} pinFirstColumn />);

    await open();
    const focused = slider("Bin");
    act(() => focused.focus());

    act(() => setNarrow(true));

    expect(slider("Bin")).toBe(focused);
    expect(focused).toHaveFocus();
    expect(focused).toHaveAttribute("aria-valuetext", "90 pixels");

    act(() => setNarrow(false));

    expect(focused).toHaveFocus();
    expect(focused).toHaveAttribute("aria-valuetext", "26 percent");
  });
});
