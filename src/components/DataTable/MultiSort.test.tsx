import { act, fireEvent, render, screen } from "@testing-library/react";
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
import { parseTableState, serializeTableState } from "./tableStateUrl";

/** A row with ties in its first two columns. */
interface Part {
  sku: string;
  bin: string;
  kind: string;
  qty: number;
}

type PartId = "bin" | "kind" | "qty" | "sku";

const builder = columns<Part>(collatorFor("en-US"));

const COLUMNS = [
  builder.key("bin", { label: "Bin" }),
  builder.key("kind", { label: "Kind" }),
  builder.key("qty", { label: "Quantity", numeric: true }),
  builder.key("sku", { label: "SKU" }),
];

const PARTS: readonly Part[] = [
  { sku: "a", bin: "north", kind: "nut", qty: 1 },
  { sku: "b", bin: "south", kind: "nut", qty: 2 },
  { sku: "c", bin: "north", kind: "bolt", qty: 3 },
  { sku: "d", bin: "north", kind: "nut", qty: 4 },
];

/** Bin ascending, then quantity descending. */
const TWO: TableState<PartId> = {
  ...DEFAULT_TABLE_STATE,
  sortColumnId: "bin",
  sortDirection: "asc",
  thenSortBy: [{ columnId: "qty", direction: "desc" }],
};

/** Three sorts, on page 2 of them. */
const THREE: TableState<PartId> = {
  ...TWO,
  thenSortBy: [
    { columnId: "kind", direction: "asc" },
    { columnId: "qty", direction: "desc" },
  ],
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

/** The two ways to leave the feature off. */
const NOT_OPTED_IN = [
  ["the handler", { onSortsChange: undefined }],
  ["the labels", { labels: { ...englishTableLabels, sorts: undefined } }],
] as const;

/** The table as a container would run it. */
function Harness({
  initial = DEFAULT_TABLE_STATE,
  ...override
}: Partial<DataTableProps<Part, PartId>> & {
  readonly initial?: TableState<PartId>;
}) {
  const [state, setState] = useState(initial);
  return (
    <>
      <output>{serializeTableState(state, "")}</output>
      <DataTable
        {...props}
        {...override}
        state={state}
        onSortChange={(columnId) =>
          setState((s) => applyTableAction(s, { type: "sort", columnId }))
        }
        onSortsChange={
          "onSortsChange" in override
            ? override.onSortsChange
            : (sorts) =>
                setState((s) => applyTableAction(s, { type: "sorts", sorts }))
        }
        onPageSizeChange={(pageSize) =>
          setState((s) => applyTableAction(s, { type: "pageSize", pageSize }))
        }
      />
    </>
  );
}

/** The part numbers on screen, in order. */
const skus = () =>
  [...document.querySelectorAll("tbody tr")].map(
    (row) => row.lastElementChild!.textContent,
  );

/** Each header's aria-sort, in column order. */
const ariaSorts = () =>
  screen
    .getAllByRole("columnheader")
    .map((header) => header.getAttribute("aria-sort"));

/** The position each header shows, or null. */
const positions = () =>
  screen
    .getAllByRole("columnheader")
    .map(
      (header) =>
        header.querySelector('span[aria-hidden="true"]')?.textContent ?? null,
    );

/** How many arrows each header draws. */
const arrows = () =>
  screen
    .getAllByRole("columnheader")
    .map((header) => header.querySelectorAll("svg").length);

/** The caption's text. */
const caption = () => document.querySelector("caption")!.textContent;

/** What the sort region announces. */
const announced = () =>
  document.querySelector('[aria-live="polite"]')!.textContent;

/** A header's sort button, by its column's name alone. */
const header = (name: string) => screen.getByRole("button", { name });

/** One Shift+click. */
async function shiftClick(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  await user.keyboard("{Shift>}");
  await user.click(header(name));
  await user.keyboard("{/Shift}");
}

describe("DataTable sorting by several columns", () => {
  it("orders by every sort and marks each header's place", () => {
    render(<DataTable {...props} />);

    expect(skus()).toEqual(["d", "c", "a", "b"]);
    // a11y: one header carries the attribute, however many are sorted.
    expect(ariaSorts()).toEqual(["ascending", null, null, null]);
    expect(positions()).toEqual(["1", null, "2", null]);
    expect(arrows()).toEqual([1, 0, 1, 0]);
    // The names are the labels alone, position and arrow left out.
    expect(header("Bin")).toBeInTheDocument();
    expect(header("Quantity")).toBeInTheDocument();
  });

  it("states the whole order in the caption and the live region", () => {
    render(<DataTable {...props} state={{ ...THREE, hasSorted: true }} />);

    expect(caption()).toBe(
      "4 rows, sorted by Bin, ascending, then by Kind, ascending, then by Quantity, descending",
    );
    expect(announced()).toBe(
      "Sorted by Bin, ascending, then by Kind, ascending, then by Quantity, descending",
    );
  });

  it("says nothing for a sort nobody pressed", () => {
    render(<DataTable {...props} />);

    expect(announced()).toBe("");
  });

  it("reads a single sort as it did, with no position", () => {
    render(
      <DataTable
        {...props}
        state={{ ...TWO, thenSortBy: undefined, hasSorted: true }}
      />,
    );

    expect(caption()).toBe("4 rows, sorted by Bin, ascending");
    expect(announced()).toBe("Sorted by Bin, ascending");
    expect(positions()).toEqual([null, null, null, null]);
  });

  it("names a hidden column that sorts", () => {
    render(
      <DataTable {...props} state={{ ...TWO, hiddenColumnIds: ["qty"] }} />,
    );

    expect(skus()).toEqual(["d", "c", "a", "b"]);
    expect(caption()).toContain("then by Quantity, descending");
    expect(positions()).toEqual(["1", null, null]);
  });

  it("promotes the next sort when the first names no column", () => {
    render(
      <DataTable
        {...props}
        state={{
          ...TWO,
          // A column the table no longer has.
          sortColumnId: "gone" as PartId,
          hasSorted: true,
        }}
      />,
    );

    expect(ariaSorts()).toEqual([null, null, "descending", null]);
    expect(caption()).toBe("4 rows, sorted by Quantity, descending");
    expect(announced()).toBe("Sorted by Quantity, descending");
  });

  it("cycles a column on Shift+click and keeps the others", async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <Harness
        initial={{ ...TWO, thenSortBy: undefined, page: 2, pageSize: 2 }}
      />,
    );

    await shiftClick(user, "Quantity");
    expect(positions()).toEqual(["1", null, "2", null]);
    // Back on page 1.
    expect(skus()).toEqual(["a", "c"]);
    expect(announced()).toContain("then by Quantity, ascending");

    await shiftClick(user, "Quantity");
    expect(skus()).toEqual(["d", "c"]);

    await shiftClick(user, "Quantity");
    expect(positions()).toEqual([null, null, null, null]);
    expect(announced()).toBe("Sorted by Bin, ascending");
  });

  it("promotes the second sort when Shift+click removes the first", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness initial={TWO} />);

    await shiftClick(user, "Bin");
    await shiftClick(user, "Bin");

    expect(ariaSorts()).toEqual([null, null, "descending", null]);
    expect(skus()).toEqual(["d", "c", "b", "a"]);
  });

  it("takes Shift+Enter on a header as a Shift+click", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness initial={{ ...TWO, thenSortBy: undefined }} />);

    header("Quantity").focus();
    await user.keyboard("{Shift>}{Enter}{/Shift}");

    expect(positions()).toEqual(["1", null, "2", null]);
  });

  it("clears the later sorts on a plain click", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness initial={TWO} />);

    await user.click(header("Quantity"));

    expect(ariaSorts()).toEqual([null, null, "ascending", null]);
    expect(positions()).toEqual([null, null, null, null]);
  });

  it("reports nothing for a fourth column", async () => {
    const user = userEvent.setup({ delay: null });
    const onSortsChange = vi.fn();
    const onSortChange = vi.fn();
    render(
      <DataTable
        {...props}
        state={THREE}
        onSortChange={onSortChange}
        onSortsChange={onSortsChange}
      />,
    );

    await shiftClick(user, "SKU");

    expect(onSortsChange).not.toHaveBeenCalled();
    expect(onSortChange).not.toHaveBeenCalled();
  });

  // Firefox sends the click a key press makes with shiftKey off.
  it("adds a sort when a Shift+key click arrives without its Shift", () => {
    const onSortsChange = vi.fn();
    const onSortChange = vi.fn();
    render(
      <DataTable
        {...props}
        onSortChange={onSortChange}
        onSortsChange={onSortsChange}
      />,
    );
    const button = header("Bin");
    act(() => {
      button.focus();
    });

    fireEvent.keyDown(button, { key: "Enter", shiftKey: true });
    fireEvent.click(button, { detail: 0 });
    expect(onSortsChange).toHaveBeenCalledOnce();

    // A pointer click, a released Shift and a lost focus each end it.
    fireEvent.click(button, { detail: 1 });
    expect(onSortChange).toHaveBeenCalledTimes(1);
    fireEvent.keyUp(button, { key: "Shift", shiftKey: false });
    fireEvent.click(button, { detail: 0 });
    expect(onSortChange).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(button, { key: "Tab", shiftKey: true });
    fireEvent.blur(button);
    fireEvent.click(button, { detail: 0 });
    expect(onSortChange).toHaveBeenCalledTimes(3);
    expect(onSortsChange).toHaveBeenCalledOnce();
  });

  it("stops a Shift+press from selecting text, and keeps the focus on the header", async () => {
    const user = userEvent.setup({ delay: null });
    render(<Harness />);
    const press = (shiftKey: boolean) => {
      const event = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        shiftKey,
      });
      act(() => {
        header("Bin").dispatchEvent(event);
      });
      return event.defaultPrevented;
    };

    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    expect(press(false)).toBe(false);
    expect(press(true)).toBe(true);
    expect(header("Bin")).toHaveFocus();
    // A scroll would move the header out from under the pointer.
    expect(focus).toHaveBeenCalledExactlyOnceWith({
      preventScroll: true,
      focusVisible: false,
    });
    focus.mockRestore();
    await shiftClick(user, "Kind");
    expect(header("Kind")).toHaveFocus();
  });

  describe.each(NOT_OPTED_IN)("without %s", (_missing, override) => {
    it("orders and describes by the first sort alone", () => {
      render(
        <DataTable
          {...props}
          {...override}
          state={{ ...TWO, hasSorted: true }}
        />,
      );

      expect(skus()).toEqual(["a", "c", "d", "b"]);
      expect(caption()).toBe("4 rows, sorted by Bin, ascending");
      expect(announced()).toBe("Sorted by Bin, ascending");
      expect(positions()).toEqual([null, null, null, null]);
      expect(arrows()).toEqual([1, 0, 0, 0]);
    });

    it("treats Shift+click as a plain click and leaves the press alone", async () => {
      const user = userEvent.setup({ delay: null });
      const onSortChange = vi.fn();
      render(
        <DataTable {...props} {...override} onSortChange={onSortChange} />,
      );

      await shiftClick(user, "Quantity");

      expect(onSortChange).toHaveBeenCalledExactlyOnceWith("qty");
      expect(props.onSortsChange).not.toHaveBeenCalled();
      const press = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        shiftKey: true,
      });
      header("Bin").dispatchEvent(press);
      expect(press.defaultPrevented).toBe(false);
    });

    it("keeps a two-sort link whole until a plain click", async () => {
      const user = userEvent.setup({ delay: null });
      const linked = {
        ...DEFAULT_TABLE_STATE,
        ...parseTableState("?sort=bin&sort=-qty", [
          "bin",
          "kind",
          "qty",
          "sku",
        ]),
      };
      render(<Harness {...override} initial={linked} />);
      const address = () => screen.getByRole("status").textContent;

      await user.selectOptions(screen.getByLabelText("Rows per page"), "25");
      expect(address()).toBe("?sort=bin&sort=-qty&size=25");

      await user.click(header("Bin"));
      expect(address()).toBe("?sort=-bin&size=25");
    });
  });
});
