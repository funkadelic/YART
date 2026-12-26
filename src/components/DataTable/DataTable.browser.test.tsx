import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import { page, userEvent } from "vitest/browser";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { englishTableLabels } from "../../englishLabels";
import { collatorFor } from "../../i18n/format";
import { columns } from "./column";
import type { ColumnShare } from "./columnWidths";
import { DataTable } from "./DataTable";
import { DEFAULT_TABLE_STATE, type TableState } from "./tableState";

// The pinned and resized columns against what a consumer can put in a cell. Only
// the shipped stylesheets, so nothing here leans on the demo's box-sizing reset.
import "../../yart.css";

/** A row whose name picks what its cells hold. */
interface Part {
  name: string;
}

const PARTS: readonly Part[] = [
  { name: "Washer" },
  { name: "Bracket" },
  { name: "Spindle" },
];

/** Wide enough that three columns overflow a phone. */
const WIDE = { display: "inline-block", width: "12rem" } as const;

/** Each of these paints above a sticky cell that has no z-index. */
const RAISED: Record<string, object> = {
  Washer: { position: "relative" },
  Bracket: { opacity: 0.5 },
  Spindle: { transform: "translateY(0)" },
};

/** A one-column pinned table, to sit inside a cell. */
function Nested() {
  const col = columns<Part>(collatorFor("en-US"));
  return (
    <div style={{ width: "14rem" }}>
      <Table columns={[col.key("name", { label: "Inner" })]} />
    </div>
  );
}

/** The table under test, pinned, over the rows above. */
function Table(props: {
  columns: Parameters<typeof DataTable<Part, string>>[0]["columns"];
}) {
  return (
    <DataTable
      rows={PARTS}
      columns={props.columns}
      getRowId={(part) => part.name}
      state={DEFAULT_TABLE_STATE}
      onSortChange={() => {}}
      onPageChange={() => {}}
      onPageSizeChange={() => {}}
      pinFirstColumn
      loading={false}
      datasetReady
      errorMessage={null}
      labels={englishTableLabels}
    />
  );
}

/** Columns holding a menu, raised content, controls, a portal and a table. */
function buildColumns(dir: "ltr" | "rtl") {
  const col = columns<Part>(collatorFor("en-US"));
  return [
    col.key("name", {
      label: "Name",
      renderCell: (name) =>
        name === "Washer" ? (
          <>
            {name} <button type="button">Menu</button>
            <span
              data-testid="menu"
              style={{
                position: "absolute",
                insetBlockStart: "100%",
                insetInlineStart: 0,
                zIndex: 1000,
              }}
            >
              Items
            </span>
          </>
        ) : (
          name
        ),
    }),
    col.accessor("badge", (part) => part.name, {
      label: "Badge",
      renderCell: (name) => (
        <span
          data-testid={`raised-${name}`}
          style={{ ...WIDE, ...RAISED[name] }}
        >
          raised
        </span>
      ),
    }),
    col.accessor("field", (part) => part.name, {
      label: "Field",
      renderCell: (name) => (
        <span style={WIDE}>
          {name === "Washer" ? (
            <input aria-label="Note" style={{ width: "8rem" }} />
          ) : null}
        </span>
      ),
    }),
    col.accessor("link", (part) => part.name, {
      label: "Link",
      renderCell: (name) => (
        <span style={WIDE}>
          {name === "Washer" ? <a href="#link">Open</a> : null}
        </span>
      ),
    }),
    col.accessor("extra", (part) => part.name, {
      label: "Extra",
      renderCell: (name) => {
        if (name === "Bracket") return <Nested />;
        if (name !== "Spindle") return null;
        // Over the pinned side of the screen, where an overlap would be read.
        return createPortal(
          <div
            data-testid="panel"
            style={{
              position: "fixed",
              top: 0,
              [dir === "rtl" ? "right" : "left"]: 0,
              height: "3rem",
              overflow: "auto",
            }}
          >
            <div style={{ height: "4rem" }} />
            <button type="button">Portaled</button>
          </div>,
          document.body,
        );
      },
    }),
  ];
}

/** The outer table's scroller. */
const scroller = () => document.querySelector("table")!.parentElement!;

/** The outer table's cell at a body row and column. */
const cell = (row: number, column: number) =>
  document.querySelector("table")!.tBodies[0]!.rows[row]!.cells[column]!;

/** How far the pinned column covers an element's leading edge; negative is clear. */
function covered(element: Element, rtl: boolean): number {
  const pin = document
    .querySelector("table")!
    .tHead!.rows[0]!.cells[0]!.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return rtl ? box.right - pin.left : pin.right - box.left;
}

/** Scrolls the table so the pinned column covers that much of the element. */
function tuckUnder(element: Element, pixels: number, rtl: boolean): void {
  scroller().scrollLeft += (rtl ? -1 : 1) * (pixels - covered(element, rtl));
}

/** What is painted on top at the middle of an element. */
function topAt(element: Element): Element {
  const box = element.getBoundingClientRect();
  return document.elementFromPoint(
    box.left + box.width / 2,
    box.top + box.height / 2,
  )!;
}

beforeEach(async () => {
  await page.viewport(360, 800);
});

afterEach(async () => {
  cleanup();
  window.scrollTo(0, 0);
  await page.viewport(1280, 900);
});

describe.each(["ltr", "rtl"] as const)("a pinned column, %s", (dir) => {
  const rtl = dir === "rtl";

  /** Renders the table, with room above to scroll the page when asked. */
  const show = (above = 0) =>
    render(
      <div dir={dir}>
        <div style={{ height: above }} />
        <Table columns={buildColumns(dir)} />
        <div style={{ height: 1500 }} />
      </div>,
    );

  /** The controls in the first row that the cases move between. */
  const note = () => screen.getByRole("textbox", { name: "Note" });
  const link = () => screen.getByRole("link", { name: "Open" });
  const menu = () => screen.getByRole("button", { name: "Menu" });

  it("covers positioned, translucent and transformed content", () => {
    show();

    PARTS.forEach((part, row) => {
      const raised = screen.getByTestId(`raised-${part.name}`);
      const pin = cell(row, 0).getBoundingClientRect();
      const box = raised.getBoundingClientRect();
      scroller().scrollLeft +=
        box.left + box.width / 2 - (pin.left + pin.width / 2);

      expect(cell(row, 0).contains(topAt(raised)), part.name).toBe(true);
    });
  });

  it("keeps a menu in a pinned cell above the next row", async () => {
    show();

    await userEvent.setup().click(menu());

    const items = screen.getByTestId("menu");
    expect(topAt(items)).toBe(items);
  });

  it("keeps its stacking order inside the table", () => {
    // A positioned sibling after the table, as a consumer's banner might be.
    render(
      <div dir={dir}>
        <Table columns={buildColumns(dir)} />
        <div
          data-testid="overlay"
          style={{ position: "relative", marginTop: "-22rem", height: "22rem" }}
        />
      </div>,
    );

    expect(topAt(cell(2, 0))).toBe(screen.getByTestId("overlay"));
  });

  it("scrolls a control out by as much as the pinned cell covers", async () => {
    show();
    note().focus();
    tuckUnder(link(), 8, rtl);

    await userEvent.setup().tab();

    expect(link()).toHaveFocus();
    // Clear by the ring's room, not by a share of the scroller.
    expect(covered(link(), rtl)).toBeCloseTo(-4, 0);
  });

  it("keeps the position on focus inside the pinned column", async () => {
    show();
    note().focus();
    scroller().scrollLeft = rtl ? -40 : 40;
    const before = scroller().scrollLeft;

    await userEvent.setup().tab({ shift: true });

    expect(menu()).toHaveFocus();
    expect(scroller().scrollLeft).toBe(before);
  });

  it("leaves a control already clear where it is", async () => {
    show();
    note().focus();
    tuckUnder(link(), -20, rtl);
    const before = scroller().scrollLeft;

    await userEvent.setup().tab();

    expect(link()).toHaveFocus();
    expect(scroller().scrollLeft).toBe(before);
  });

  it("does not move a text field clicked while partly covered", async () => {
    show();
    tuckUnder(note(), 8, rtl);
    const before = scroller().scrollLeft;

    await userEvent.setup().click(note());

    expect(note()).toHaveFocus();
    expect(scroller().scrollLeft).toBe(before);
  });

  it("leaves a script's focus alone after a click", async () => {
    show();
    await userEvent.setup().click(cell(1, 0));
    tuckUnder(link(), 8, rtl);
    const before = scroller().scrollLeft;

    link().focus();

    expect(scroller().scrollLeft).toBe(before);
  });

  it("reveals a control without scrolling the page", async () => {
    show(1500);
    await userEvent.setup().tab();
    tuckUnder(link(), 8, rtl);
    window.scrollTo(0, 0);

    link().focus({ preventScroll: true });

    expect(window.scrollY).toBe(0);
    expect(covered(link(), rtl)).toBeLessThan(0);
  });

  it("ignores a control portaled outside the table", async () => {
    show();
    await userEvent.setup().tab();
    scroller().scrollLeft = rtl ? -100 : 100;
    const before = scroller().scrollLeft;

    screen
      .getByRole("button", { name: "Portaled" })
      .focus({ preventScroll: true });

    expect(scroller().scrollLeft).toBe(before);
    expect(screen.getByTestId("panel").scrollTop).toBe(0);
  });

  it("leaves a nested table alone when an outer row is hovered", async () => {
    show();
    const inner = [
      ...cell(1, 4).querySelectorAll("th:first-child, td:first-child"),
    ];
    const paint = (element: Element) =>
      getComputedStyle(element).backgroundColor;
    const resting = inner.map(paint);
    const outer = paint(cell(1, 0));

    await userEvent.setup().hover(cell(1, 0));

    expect(paint(cell(1, 0))).not.toBe(outer);
    expect(inner.map(paint)).toEqual(resting);
  });
});

/** A word with nowhere to break, far wider than the column it is put in. */
const LONG_WORD = "Pneumonoultramicroscopicsilicovolcanoconiosis";

/** Four columns, the second holding the long word in its header and cells. */
function widthColumns(nested = false): Parameters<typeof Table>[0]["columns"] {
  const col = columns<Part>(collatorFor("en-US"));
  return [
    col.key("name", {
      label: "Name",
      renderCell: (name) => (nested && name === "Washer" ? <Nested /> : name),
    }),
    col.accessor("code", (part) => part.name, {
      label: LONG_WORD,
      renderCell: () => LONG_WORD,
    }),
    col.accessor("kind", (part) => part.name, { label: "Kind" }),
    col.accessor("extra", (part) => part.name, { label: "Extra" }),
  ];
}

const SHARES: readonly ColumnShare[] = [
  { columnId: "name", share: 40 },
  { columnId: "code", share: 10 },
  { columnId: "kind", share: 30 },
  { columnId: "extra", share: 20 },
];

/** The table under test at the given widths. */
function Sized({
  shares = SHARES,
  state,
  nested,
  controls,
}: {
  shares?: readonly ColumnShare[];
  state?: Partial<TableState<string>>;
  nested?: boolean;
  controls?: boolean;
}) {
  return (
    <DataTable
      rows={PARTS}
      columns={widthColumns(nested)}
      getRowId={(part) => part.name}
      state={{ ...DEFAULT_TABLE_STATE, ...state }}
      columnWidths={{ wide: shares, narrow: [] }}
      onColumnWidthsChange={controls ? () => {} : undefined}
      onSortChange={() => {}}
      onPageChange={() => {}}
      onPageSizeChange={() => {}}
      loading={false}
      datasetReady
      errorMessage={null}
      labels={englishTableLabels}
    />
  );
}

/** The outer table's header cells. */
const headers = () => [
  ...document.querySelector("table")!.tHead!.rows[0]!.cells,
];

/** Asserts each header cell is its percentage of the table, to half a pixel. */
function expectShares(percents: readonly number[]): void {
  const table = document.querySelector("table")!.getBoundingClientRect().width;
  const cells = headers();

  expect(cells).toHaveLength(percents.length);
  percents.forEach((percent, position) => {
    const width = cells[position]!.getBoundingClientRect().width;
    expect(
      Math.abs(width - (table * percent) / 100),
      `column ${position}: ${width} of ${table}`,
    ).toBeLessThanOrEqual(0.5);
  });
}

describe.each(["ltr", "rtl"] as const)("column shares, %s", (dir) => {
  beforeEach(async () => {
    await page.viewport(1024, 800);
  });

  /** Renders in the reading direction, and returns a way to render again. */
  const show = (table: ReactElement) => {
    const { rerender } = render(<div dir={dir}>{table}</div>);
    return (next: ReactElement) => rerender(<div dir={dir}>{next}</div>);
  };

  it("gives each header cell its share of the table", () => {
    show(<Sized />);

    expectShares([40, 10, 30, 20]);
  });

  it("draws a column with no share, and one given 0, wider than 0", () => {
    show(
      <Sized
        shares={[
          { columnId: "name", share: 50 },
          { columnId: "code", share: 50 },
          { columnId: "kind", share: 0 },
        ]}
      />,
    );

    for (const header of headers()) {
      expect(header.getBoundingClientRect().width).toBeGreaterThan(0);
    }
  });

  it("scales the rest while a column is hidden", () => {
    const again = show(<Sized />);

    again(<Sized state={{ hiddenColumnIds: ["extra"] }} />);
    expectShares([50, 12.5, 37.5]);

    again(<Sized />);
    expectShares([40, 10, 30, 20]);
  });

  it("keeps a long word inside the narrowest column", () => {
    show(<Sized />);

    const body = document.querySelector("table")!.tBodies[0]!;
    for (const holder of [headers()[1]!, body.rows[0]!.cells[1]!]) {
      const range = document.createRange();
      range.selectNodeContents(holder);
      const box = holder.getBoundingClientRect();
      const text = range.getBoundingClientRect();

      expect(text.left).toBeGreaterThanOrEqual(box.left - 0.5);
      expect(text.right).toBeLessThanOrEqual(box.right + 0.5);
    }
  });

  it("shows a sorted narrow column's chevron at full size", () => {
    show(<Sized state={{ sortColumnId: "code", sortDirection: "asc" }} />);

    const chevron = headers()[1]!.querySelector("svg")!;
    expect(chevron.getBoundingClientRect().width).toBeCloseTo(
      parseFloat(getComputedStyle(chevron).fontSize),
      0,
    );
  });

  it("leaves a table nested in a cell its own content box", () => {
    show(<Sized nested />);

    const inner = document.querySelector("table table th")!;
    expect(getComputedStyle(inner).boxSizing).toBe("content-box");
  });

  it("keeps each drag handle inside its cell, at the end of it", () => {
    show(<Sized controls />);

    const handles = headers().flatMap((header, position) => {
      const style = getComputedStyle(header);
      expect(style.position, `column ${position}`).toBe("relative");
      expect(style.backgroundClip).toBe("padding-box");

      const handle = header.querySelector(":scope > span[aria-hidden]");
      if (!handle) return [];
      const cell = header.getBoundingClientRect();
      const box = handle.getBoundingClientRect();
      const [inner, outer] =
        dir === "rtl" ? [box.right, box.left] : [box.left, box.right];
      const end = dir === "rtl" ? cell.left : cell.right;

      expect(box.width).toBeGreaterThan(0);
      expect(Math.abs(outer - end)).toBeLessThanOrEqual(0.5);
      expect(inner).toBeGreaterThan(cell.left);
      expect(inner).toBeLessThan(cell.right);
      return [handle];
    });

    expect(handles).toHaveLength(3);
  });
});

describe.each(["ltr", "rtl"] as const)("a narrow screen, %s", (dir) => {
  beforeEach(async () => {
    // Still the narrow layout, and wide enough that three columns fit.
    await page.viewport(700, 800);
  });

  it("draws the columns the same with and without shares", () => {
    const state = { hiddenColumnIds: ["extra"] };
    const widths = () =>
      headers().map((header) => header.getBoundingClientRect().width);
    const { rerender } = render(
      <div dir={dir}>
        <Sized shares={[]} state={state} />
      </div>,
    );
    const without = widths();

    rerender(
      <div dir={dir}>
        <Sized state={state} />
      </div>,
    );

    expect(without).toHaveLength(3);
    expect(widths()).toEqual(without);
  });
});

/** A pinned name, a number column and two wide ones, at saved sizes. */
function Saved({ controls = false }: { readonly controls?: boolean }) {
  const col = columns<Part>(collatorFor("en-US"));
  const filler = (id: string) =>
    col.accessor(id, (part) => part.name, {
      label: id,
      renderCell: () => <span style={WIDE}>x</span>,
    });
  return (
    <DataTable
      rows={PARTS}
      columns={[
        col.key("name", { label: "Name" }),
        col.accessor("count", (part) => part.name.length, {
          label: "Count",
          numeric: true,
        }),
        filler("kind"),
        filler("extra"),
      ]}
      getRowId={(part) => part.name}
      state={DEFAULT_TABLE_STATE}
      columnWidths={{
        wide: [],
        narrow: [
          { columnId: "name", size: 300 },
          { columnId: "count", size: 240 },
        ],
      }}
      onColumnWidthsChange={controls ? () => {} : undefined}
      pinFirstColumn
      onSortChange={() => {}}
      onPageChange={() => {}}
      onPageSizeChange={() => {}}
      loading={false}
      datasetReady
      errorMessage={null}
      labels={englishTableLabels}
    />
  );
}

/** Where an element's text ends in the reading direction. */
function textEnd(element: Element, rtl: boolean): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  const box = range.getBoundingClientRect();
  return rtl ? box.left : box.right;
}

describe.each(["ltr", "rtl"] as const)("column sizes, %s", (dir) => {
  beforeEach(async () => {
    await page.viewport(390, 800);
    render(
      <div dir={dir}>
        <Saved />
      </div>,
    );
  });

  it("draws a column at its size, and the table scrolls", () => {
    const width = headers()[1]!.getBoundingClientRect().width;

    expect(Math.abs(width - 240), `${width}`).toBeLessThanOrEqual(0.5);
    expect(scroller().scrollWidth).toBeGreaterThan(scroller().clientWidth);
  });

  it("keeps the pinned column within its share of the scroller", () => {
    expect(headers()[0]!.getBoundingClientRect().width).toBeLessThanOrEqual(
      scroller().clientWidth * 0.45 + 0.5,
    );
  });

  it("ends a widened number column's label where its figures end", () => {
    const rtl = dir === "rtl";
    const label = textEnd(headers()[1]!.querySelector("button")!, rtl);

    expect(Math.abs(label - textEnd(cell(0, 1), rtl))).toBeLessThanOrEqual(0.5);
  });
});

describe.each(["ltr", "rtl"] as const)("the width panel, %s", (dir) => {
  it("leaves the table scrolled where it was while it measures", async () => {
    await page.viewport(390, 800);
    render(
      <div dir={dir}>
        <Saved controls />
      </div>,
    );
    scroller().scrollLeft = dir === "rtl" ? -10000 : 10000;
    const scrolled = scroller().scrollLeft;

    await page.getByText("Column widths").click();
    await screen.findByRole("slider", { name: "Width of Count" });

    expect(scrolled).not.toBe(0);
    expect(scroller().scrollLeft).toBe(scrolled);
  });
});
