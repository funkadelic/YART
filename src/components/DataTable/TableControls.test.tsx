import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { layOutHeader } from "../../test/headerCells";
import { required } from "../../test/required";
import {
  installResizeObserverStub,
  resize,
} from "../../test/resizeObserverStub";
import { toggleDetails } from "../../test/toggleDetails";
import { columns } from "./column";
import { DataTable, type DataTableProps } from "./DataTable";
import {
  DEFAULT_TABLE_STATE,
  type ColumnFilter,
  type TableState,
} from "./tableState";

/** A row type the application never has. */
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
  builder.key("qty", { label: "Quantity", filter: "range" }),
];

const PARTS: readonly Part[] = [
  { sku: "a", bin: "north", qty: 1 },
  { sku: "b", bin: "south", qty: 5 },
];

const NORTH = { columnId: "bin", type: "values", values: ["north"] } as const;
const QTY = { columnId: "qty", type: "range", min: 1 } as const;

/** Every control on, over spied handlers. */
const props = {
  rows: PARTS,
  columns: COLUMNS,
  getRowId: (part: Part) => part.sku,
  state: DEFAULT_TABLE_STATE,
  onSortChange: vi.fn(),
  onSortsChange: vi.fn(),
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  onHiddenColumnsChange: vi.fn(),
  onColumnWidthsChange: vi.fn(),
  onFiltersChange: vi.fn(),
  loading: false,
  datasetReady: true,
  errorMessage: null,
  labels: englishTableLabels,
} satisfies DataTableProps<Part, PartId>;

/** The table beside a text field and a button of the host's. */
function Host({
  initial = [],
}: {
  readonly initial?: readonly ColumnFilter<PartId>[];
}) {
  const [filters, setFilters] = useState(initial);
  return (
    <>
      <DataTable
        {...props}
        state={{ ...DEFAULT_TABLE_STATE, filters }}
        onFiltersChange={setFilters}
      />
      <input aria-label="Host field" />
      <button type="button" disabled>
        Host disabled
      </button>
      <button type="button">Host button</button>
    </>
  );
}

/** The menu a label names. */
const menu = (label: string) =>
  required(
    screen.getByText(label).closest("details") ?? undefined,
    `the ${label} menu`,
  );

/** The host's button, outside every menu. */
const outside = () => screen.getByRole("button", { name: "Host button" });

/** Each menu's button text, in document order. */
const buttons = () =>
  [...document.querySelectorAll("summary")].map((s) => s.textContent);

describe("the search slot", () => {
  it("shows before the menus from the first render, and stays the same box", () => {
    const search = <input aria-label="Search" />;
    const view = render(
      <DataTable {...props} search={search} datasetReady={false} />,
    );
    const box = screen.getByRole("textbox", { name: "Search" });
    box.focus();
    expect(document.querySelector("summary")).toBeNull();

    view.rerender(<DataTable {...props} search={search} />);

    expect(screen.getByRole("textbox", { name: "Search" })).toBe(box);
    expect(box).toHaveFocus();
    expect(
      box.compareDocumentPosition(menu("Filters")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("a table menu", () => {
  it("closes on Escape alone, and hands focus back to its button", () => {
    render(<Host />);
    toggleDetails("Sort", true);
    const select = screen.getByRole("combobox", { name: "Sort column 1" });
    select.focus();

    fireEvent.keyDown(select, { key: "a" });
    fireEvent.keyDown(select, { key: "Escape", isComposing: true });
    expect(menu("Sort").open).toBe(true);

    const passed = fireEvent.keyDown(select, { key: "Escape" });

    expect(menu("Sort").open).toBe(false);
    expect(menu("Sort").querySelector("summary")).toHaveFocus();
    // A host's dialog around the table stays open.
    expect(passed).toBe(false);
  });

  it("leaves Escape to the host while it is closed", () => {
    render(<Host />);
    toggleDetails("Sort", true);
    toggleDetails("Sort", false);

    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
  });

  it("closes on a click outside, one the host stops included", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Host />);
    toggleDetails("Sort", true);
    outside().addEventListener("click", (event) => event.stopPropagation());

    await user.click(screen.getByRole("group", { name: "Sort" }));
    expect(menu("Sort").open).toBe(true);
    await user.click(outside());

    expect(menu("Sort").open).toBe(false);
  });

  it("closes as another menu opens", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Host />);
    toggleDetails("Sort", true);

    await user.click(screen.getByText("Columns"));

    expect(menu("Sort").open).toBe(false);
    expect(menu("Columns").open).toBe(true);
  });

  it.each(["started", "ended"])(
    "stays open for a press that %s inside",
    (end) => {
      render(<Host />);
      toggleDetails("Sort", true);
      const inside = screen.getByRole("combobox", { name: "Sort column 1" });

      fireEvent.pointerDown(end === "started" ? inside : outside());
      fireEvent.pointerUp(end === "ended" ? inside : outside());
      // The browser fires the click on what holds both ends.
      fireEvent.click(document.body);
      expect(menu("Sort").open).toBe(true);

      // Only that press is let through.
      fireEvent.click(document.body);
      expect(menu("Sort").open).toBe(false);
    },
  );

  // Safari on iOS sends no click for a tap on plain content.
  it.each([
    [
      "closes for a touch on plain content",
      "touch",
      () => document.body,
      false,
    ],
    ["waits for the click of a touch on a button", "touch", outside, true],
    [
      "closes for a touch on a disabled control",
      "touch",
      () => screen.getByRole("button", { name: "Host disabled" }),
      false,
    ],
    ["waits for the click of a mouse", "mouse", () => document.body, true],
    [
      "stays open for a touch inside",
      "touch",
      () => screen.getByRole("group", { name: "Sort" }),
      true,
    ],
  ])("%s", (_label, pointerType, target, open) => {
    render(<Host />);
    toggleDetails("Sort", true);

    fireEvent.pointerDown(target(), { pointerType });
    fireEvent.pointerUp(target(), { pointerType });

    expect(menu("Sort").open).toBe(open);
  });

  it("follows the keyboard again after a press that became a scroll", () => {
    render(<Host />);
    toggleDetails("Sort", true);
    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    fireEvent.pointerCancel(document.body, { pointerType: "touch" });

    act(() => outside().focus());

    expect(menu("Sort").open).toBe(false);
  });

  it.each([
    ["past the row's end", { left: 200, right: 500 }, true],
    ["past its start", { left: -20, right: 280 }, true],
    ["inside it", { left: 100, right: 400 }, false],
  ])("fits a panel that lands %s", (_label, panel, fitted) => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const box = this.className.includes("panel")
          ? panel
          : { left: 0, right: 400 };
        return DOMRect.fromRect({
          x: box.left,
          width: box.right - box.left,
        });
      },
    );
    installResizeObserverStub();
    render(<Host />);
    toggleDetails("Sort", true);
    const menus = required(menu("Sort").parentElement ?? undefined, "menus");
    const isFitted = () => menu("Sort").className.includes("fitted");
    expect(isFitted()).toBe(fitted);

    // The row's own size, then a count that moves the button within it.
    Object.assign(panel, { left: 100, right: 400 });
    resize(required(menus.parentElement ?? undefined, "row"));
    expect(isFitted()).toBe(false);
    Object.assign(panel, { left: 120, right: 420 });
    resize(menus);
    expect(isFitted()).toBe(true);
  });

  it("closes in a shadow root for keyboard focus, and waits for a tap's click", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = host.attachShadow({ mode: "open" });
    const container = root.appendChild(document.createElement("div"));
    const view = render(<Host />, { container });
    const details = required(root.querySelectorAll("details")[1], "Sort");
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    const button = required(
      [...root.querySelectorAll("button")].at(-1),
      "host",
    );

    fireEvent.pointerDown(button, { pointerType: "touch" });
    fireEvent.pointerUp(button, { pointerType: "touch" });
    expect(details.open).toBe(true);
    act(() => button.focus());
    expect(details.open).toBe(false);

    view.unmount();
    host.remove();
  });

  it("stays open for a checkbox that goes away as it is pressed", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Host initial={[{ ...NORTH, values: ["east"] }]} />);
    toggleDetails("Filters", true);
    toggleDetails("Filter by Bin", true);

    await user.click(screen.getByRole("checkbox", { name: "east" }));

    expect(screen.queryByRole("checkbox", { name: "east" })).toBeNull();
    expect(menu("Filters").open).toBe(true);
    expect(menu("Filter by Bin").open).toBe(true);
  });

  it("closes when keyboard focus leaves it, not when it moves within", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Host />);
    toggleDetails("Sort", true);
    menu("Sort").querySelector("summary")!.focus();

    await user.tab();
    expect(
      screen.getByRole("combobox", { name: "Sort column 1" }),
    ).toHaveFocus();
    expect(menu("Sort").open).toBe(true);
    // The direction select is disabled, so this leaves.
    await user.tab();

    expect(menu("Columns").querySelector("summary")).toHaveFocus();
    expect(menu("Sort").open).toBe(false);
  });

  it("waits for the click when a press moves the focus out", () => {
    render(<Host />);
    toggleDetails("Sort", true);
    const field = screen.getByRole("textbox", { name: "Host field" });

    fireEvent.pointerDown(field);
    act(() => field.focus());
    expect(menu("Sort").open).toBe(true);
    fireEvent.pointerUp(field);
    fireEvent.click(field);

    expect(menu("Sort").open).toBe(false);
  });

  it.each([
    ["a finished press", () => fireEvent.pointerUp(document.body)],
    // A context menu can swallow the end of one.
    [
      "a key after an unfinished one",
      () => fireEvent.keyDown(document.body, { key: "Tab" }),
    ],
  ])("follows the keyboard again after %s", (_label, finish) => {
    render(<Host />);
    toggleDetails("Sort", true);
    fireEvent.pointerDown(menu("Sort"));

    finish();
    act(() => screen.getByRole("textbox", { name: "Host field" }).focus());

    expect(menu("Sort").open).toBe(false);
  });

  it("ignores focus that is not from the keyboard", () => {
    render(<Host />);
    toggleDetails("Sort", true);
    const button = outside();
    const matches = vi.spyOn(button, "matches").mockReturnValue(false);

    act(() => button.focus());

    expect(matches).toHaveBeenCalledWith(":focus-visible");
    expect(menu("Sort").open).toBe(true);
  });

  it("applies a bound typed before a click elsewhere", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Host />);
    toggleDetails("Filters", true);
    toggleDetails("Filter by Quantity", true);

    fireEvent.change(screen.getByRole("spinbutton", { name: "Minimum" }), {
      target: { value: "5" },
    });
    await user.click(outside());

    expect(
      await screen.findByRole("button", { name: "Clear Quantity: 5 or more" }),
    ).toBeInTheDocument();
  });
});

describe("the row of menus", () => {
  it("runs filters, sort, columns, counting what is on", () => {
    const state: TableState<PartId> = {
      ...DEFAULT_TABLE_STATE,
      sortColumnId: "bin",
      sortDirection: "asc",
      thenSortBy: [{ columnId: "qty", direction: "desc" }],
      filters: [NORTH],
      hiddenColumnIds: ["sku"],
    };
    const { rerender } = render(<DataTable {...props} />);
    expect(buttons()).toEqual(["Filters", "Sort", "Columns"]);

    rerender(<DataTable {...props} state={state} />);

    expect(buttons()).toEqual(["Filters1", "Sort2", "Columns"]);
  });

  it("is not there without a control, nor before the rows", () => {
    const { container, rerender } = render(
      <DataTable
        {...props}
        onSortsChange={undefined}
        onHiddenColumnsChange={undefined}
        onColumnWidthsChange={undefined}
        onFiltersChange={undefined}
      />,
    );
    // Two live regions, the scroller and the page controls.
    expect(container.children).toHaveLength(4);

    rerender(<DataTable {...props} datasetReady={false} />);
    // Two live regions and the loading view.
    expect(container.children).toHaveLength(3);
  });

  it("names both parts of the column menu, the second by a heading", () => {
    layOutHeader([400, 300, 300]);
    render(<DataTable {...props} />);
    toggleDetails("Columns", true);

    const boxes = screen.getByRole("group", { name: "Columns" });
    const sliders = screen.getByRole("group", { name: "Column widths" });
    expect(within(boxes).getAllByRole("checkbox")).toHaveLength(3);
    expect(within(sliders).getAllByRole("slider")).toHaveLength(3);
    expect(screen.getByText("Column widths").tagName).toBe("LEGEND");
  });

  it.each([
    ["Columns", { onColumnWidthsChange: undefined }, "Column widths"],
    ["Column widths", { onHiddenColumnsChange: undefined }, "Columns"],
  ])(
    "names the column menu %s when it holds that alone",
    (name, off, other) => {
      render(<DataTable {...props} {...off} />);
      toggleDetails(name, true);

      expect(menu(name)).toContainElement(screen.getByRole("group", { name }));
      expect(screen.queryByText(other)).toBeNull();
    },
  );
});

describe("the filter chips", () => {
  it("show each filter, and are named by the sentence that holds it", () => {
    render(
      <DataTable
        {...props}
        state={{ ...props.state, filters: [QTY, NORTH] }}
      />,
    );

    const chips = screen.getAllByRole("button", { name: /^Clear / });

    expect(chips.map((chip) => chip.textContent)).toEqual([
      "Bin: north",
      "Quantity: 1 or more",
      "Clear all filters",
    ]);
    for (const chip of chips) {
      expect(chip).toHaveAccessibleName(new RegExp(chip.textContent));
    }
  });

  it("go away with the last filter, leaving focus on the filter menu", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Host initial={[NORTH]} />);
    const chip = screen.getByRole("button", { name: "Clear Bin: north" });
    const row = chip.parentElement!;

    await user.click(chip);

    expect(row).not.toBeInTheDocument();
    expect(menu("Filters").querySelector("summary")).toHaveFocus();
  });
});
