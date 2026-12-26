import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { layOutHeader } from "../../test/headerCells";
import { setNarrow } from "../../test/matchMediaStub";
import { columns } from "./column";
import type { ColumnWidths } from "./columnWidths";
import { DataTable } from "./DataTable";
import styles from "./ResizeHandle.module.scss";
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

/** The props every case shares, over a spied width handler. */
const propsWith = (
  hiddenColumnIds: readonly PartId[] = [],
  columnWidths?: ColumnWidths<PartId>,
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

/** Every handle on the page. */
const handles = () => [
  ...document.querySelectorAll<HTMLElement>(`.${styles.handle}`),
];

/** The header cells. */
const cells = () => [...document.querySelectorAll("th")];

/** What a drag has drawn on each cell. */
const drawn = (from: readonly HTMLElement[] = cells()) =>
  from.map((cell) => cell.style.getPropertyValue("inline-size"));

const NOTHING = ["", "", ""];

/** A primary mouse pointer at a horizontal position, its button held. */
const at = (clientX: number) => ({
  pointerId: 1,
  isPrimary: true,
  button: 0,
  buttons: 1,
  clientX,
});

/** The same pointer once its button is up. */
const up = (clientX: number) => ({ ...at(clientX), buttons: 0 });

/** Presses the first handle at 0 and moves to `clientX`. */
function drag(clientX: number): HTMLElement {
  const handle = handles()[0]!;
  fireEvent.pointerDown(handle, at(0));
  fireEvent.pointerMove(handle, at(clientX));
  return handle;
}

/** Cells at 400, 300 and 300 pixels, and the table over them. */
function show(props = propsWith()) {
  layOutHeader([400, 300, 300]);
  return { props, ...render(<DataTable {...props} />) };
}

const capture = vi.fn();

// jsdom cannot capture a pointer. Each test file has its own environment.
beforeEach(() => {
  Element.prototype.setPointerCapture = capture;
});

afterEach(() => {
  capture.mockClear();
});

describe("ResizeHandle", () => {
  it.each([
    [[], ["SKU", "Bin"]],
    [["qty"], ["SKU"]],
    [["sku"], ["Bin"]],
    [["sku", "bin"], []],
  ] as const)("follows every column but the last, hiding %j", (hidden, on) => {
    render(<DataTable {...propsWith(hidden)} />);

    expect(
      handles().map((handle) => handle.parentElement!.textContent),
    ).toEqual(on);
  });

  it.each([
    ["without the handler", { onColumnWidthsChange: undefined }],
    [
      "without the labels",
      { labels: { ...englishTableLabels, columnWidths: undefined } },
    ],
  ])("is not there %s", (_label, override) => {
    render(<DataTable {...propsWith()} {...override} />);

    expect(handles()).toHaveLength(0);
  });

  it("is not there on a narrow screen, where the panel is", () => {
    setNarrow(true);
    render(<DataTable {...propsWith()} />);

    expect(handles()).toHaveLength(0);
    expect(screen.getByText("Column widths")).toBeInTheDocument();
  });

  it("is hidden from assistive technology and takes no focus", () => {
    render(<DataTable {...propsWith()} />);

    for (const handle of handles()) {
      expect(handle).toHaveAttribute("aria-hidden", "true");
      expect(handle).not.toHaveAttribute("tabindex");
      expect(handle).not.toHaveAttribute("role");
    }
    for (const name of ["SKU", "Bin", "Quantity"]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
    }
  });

  it("draws a drag and reports it once, on release", () => {
    const { props } = show();

    const handle = drag(100);

    expect(capture).toHaveBeenCalledWith(1);
    expect(drawn()).toEqual(["50%", "20%", "30%"]);
    expect(props.onColumnWidthsChange).not.toHaveBeenCalled();

    fireEvent.pointerUp(handle, up(100));
    fireEvent.lostPointerCapture(handle, at(100));

    expect(props.onColumnWidthsChange).toHaveBeenCalledExactlyOnceWith({
      wide: [
        { columnId: "sku", share: 50 },
        { columnId: "bin", share: 20 },
        { columnId: "qty", share: 30 },
      ],
      narrow: [],
    });
    expect(drawn()).toEqual(NOTHING);
  });

  it("starts from the measured share on every cell", () => {
    show();

    // Canceled, so the press keeps focus and text selection where they are.
    expect(fireEvent.pointerDown(handles()[0]!, at(0))).toBe(false);

    expect(drawn()).toEqual(["40%", "30%", "30%"]);
  });

  it("stops at the minimum on either side and follows the pointer back", () => {
    show();
    const handle = drag(1000);
    const shares = () => drawn().map(parseFloat);

    // 6rem of 1000px is 9.6 percent.
    expect(shares()[0]).toBeCloseTo(60.4);
    expect(shares()[1]).toBeCloseTo(9.6);

    fireEvent.pointerMove(handle, at(-1000));
    expect(shares()[0]).toBeCloseTo(9.6);
    expect(shares()[1]).toBeCloseTo(60.4);

    fireEvent.pointerMove(handle, at(100));
    expect(drawn()).toEqual(["50%", "20%", "30%"]);
  });

  it("widens to the left when reading right to left", () => {
    show();
    for (const cell of cells()) cell.style.direction = "rtl";

    drag(-100);

    expect(drawn()).toEqual(["50%", "20%", "30%"]);
  });

  it.each([
    [
      "a press without a move",
      (handle: HTMLElement) => fireEvent.pointerUp(handle, up(0)),
      0,
    ],
    [
      "a cancel",
      (handle: HTMLElement) => fireEvent.pointerCancel(handle, at(100)),
      100,
    ],
    [
      "a move with no button held",
      (handle: HTMLElement) => fireEvent.pointerMove(handle, up(100)),
      100,
    ],
    [
      "a lost capture",
      (handle: HTMLElement) => fireEvent.lostPointerCapture(handle, at(100)),
      100,
    ],
    ["a switch to the narrow layout", () => act(() => setNarrow(true)), 100],
  ])("leaves nothing behind after %s", (_label, end, moved) => {
    const { props } = show();
    const handle = drag(moved);

    end(handle);
    fireEvent.pointerUp(handle, up(moved));

    expect(drawn()).toEqual(NOTHING);
    expect(props.onColumnWidthsChange).not.toHaveBeenCalled();
  });

  it("leaves nothing behind after an unmount", () => {
    const { props, unmount } = show();
    drag(100);
    const held = cells();

    unmount();

    expect(drawn(held)).toEqual(NOTHING);
    expect(props.onColumnWidthsChange).not.toHaveBeenCalled();
  });

  it.each([
    ["a right button press", { button: 2, buttons: 2 }],
    ["a Ctrl+click, which opens a context menu on macOS", { ctrlKey: true }],
    ["a pointer that is not primary", { isPrimary: false }],
  ])("ignores %s", (_label, override) => {
    show();

    fireEvent.pointerDown(handles()[0]!, { ...at(0), ...override });

    expect(drawn()).toEqual(NOTHING);
    expect(capture).not.toHaveBeenCalled();
  });

  it("ignores a second press and another pointer during a drag", () => {
    const { props } = show();
    const handle = drag(100);
    const other = { ...at(-100), pointerId: 2 };

    fireEvent.pointerDown(handle, other);
    fireEvent.pointerDown(handles()[1]!, other);
    fireEvent.pointerMove(handle, other);
    fireEvent.pointerCancel(handle, other);
    fireEvent.lostPointerCapture(handle, other);
    fireEvent.pointerUp(handle, other);

    expect(drawn()).toEqual(["50%", "20%", "30%"]);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(props.onColumnWidthsChange).not.toHaveBeenCalled();
  });

  it("ignores a press on a table with no layout", () => {
    render(<DataTable {...propsWith()} />);

    expect(fireEvent.pointerDown(handles()[0]!, at(0))).toBe(true);

    expect(drawn()).toEqual(NOTHING);
    expect(capture).not.toHaveBeenCalled();
  });

  it("shows a width React wrote during the drag once it ends", () => {
    const { props, rerender } = show();
    const handle = drag(100);

    rerender(
      <DataTable
        {...props}
        columnWidths={{ wide: [{ columnId: "sku", share: 70 }], narrow: [] }}
      />,
    );
    fireEvent.pointerCancel(handle, at(100));

    expect(drawn()).toEqual(NOTHING);
    // The two columns with no share take the average, 70.
    expect(parseFloat(cells()[0]!.style.width)).toBeCloseTo(100 / 3);
  });
});
