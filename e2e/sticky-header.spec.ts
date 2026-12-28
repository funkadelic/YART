import { expect, test, type Locator, type Page } from "@playwright/test";

// The header row stays in view on wide screens. Only a real engine has layout.

// As the other specs allow for the dataset to arrive.
const DATASET_READY_TIMEOUT_MS = 20_000;

/** A row far enough down that the header has stuck. */
const MIDDLE_ROW = 50;

/** The height of a host page's own fixed header, for the offset. */
const HOST_HEADER_PX = 64;

/** The class the stickyHeader prop adds to the table's container. */
const STICKY_CLASS = /yart-DataTable__stickyHeader/;

/** Loads the cities page at 100 rows and returns its table. */
async function open(page: Page): Promise<Locator> {
  await page.goto("/?size=100");
  const table = page.getByRole("table");
  await expect(table).toBeVisible({ timeout: DATASET_READY_TIMEOUT_MS });
  return table;
}

/** The element's box, which must be rendered. */
async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (bounds === null) throw new Error("not rendered");
  return bounds;
}

/** Scrolls the page so that the element's top sits `top` px down the viewport. */
async function scrollTo(locator: Locator, top: number): Promise<void> {
  await locator.evaluate((element, offset) => {
    window.scrollBy(0, element.getBoundingClientRect().top - offset);
  }, top);
}

/** Whether the element is what a pointer at its own center would hit. */
function isOnTop(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    return element.contains(hit);
  });
}

/** The first cell of the middle row, for content a consumer would render. */
function middleCell(table: Locator): Locator {
  return table.locator("tbody tr").nth(MIDDLE_ROW).locator("td").first();
}

/**
 * Puts a button in two neighboring body cells, standing for a consumer's
 * renderCell, and Shift+Tabs to the upper one while it is behind the header.
 */
async function tabBackward(
  page: Page,
  table: Locator,
  headerTop = 0,
): Promise<Locator> {
  const rows = table.locator("tbody tr");
  for (const index of [MIDDLE_ROW, MIDDLE_ROW + 1]) {
    await rows
      .nth(index)
      .locator("td")
      .first()
      .evaluate((cell) => {
        const button = document.createElement("button");
        button.textContent = "Open";
        cell.replaceChildren(button);
      });
  }
  const upper = rows.nth(MIDDLE_ROW).getByRole("button");
  // Eight px into the stuck header.
  await scrollTo(upper, headerTop + 8);
  expect(await isOnTop(upper)).toBe(false);
  await rows
    .nth(MIDDLE_ROW + 1)
    .getByRole("button")
    .evaluate((button: HTMLElement) => button.focus({ preventScroll: true }));
  await page.keyboard.press("Shift+Tab");
  await expect(upper).toBeFocused();
  return upper;
}

test.describe("on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the header stays at the top and still sorts there", async ({
    page,
  }) => {
    const table = await open(page);
    const header = table.locator("th").first();
    const sort = header.getByRole("button");

    await scrollTo(table.locator("tbody tr").nth(MIDDLE_ROW), 200);

    expect((await box(header)).y).toBeCloseTo(0, 0);
    expect(await isOnTop(sort)).toBe(true);
    // Collapsed borders would leave the header's rule behind.
    await expect(table).toHaveCSS("border-collapse", "separate");

    const { x, y, width, height } = await box(sort);
    await page.mouse.click(x + width / 2, y + height / 2);

    await expect(header).toHaveAttribute("aria-sort", "ascending");
    expect((await box(header)).y).toBeCloseTo(0, 0);
  });

  test("the header leaves with the end of the table", async ({ page }) => {
    const table = await open(page);
    const header = table.locator("th").first();

    // The demo's footer is short, so the page needs room to pass the table.
    await page.evaluate(() => {
      document.body.style.paddingBlockEnd = "100vh";
    });
    // The last row ends 20px below the top, less than the header's height.
    const last = table.locator("tbody tr").last();
    await scrollTo(last, 20 - (await box(last)).height);

    const end = await box(table);
    const stuck = await box(header);
    expect(stuck.y).toBeLessThan(0);
    // Carried off by the table's end.
    expect(stuck.y + stuck.height).toBeCloseTo(end.y + end.height, 0);
  });

  test("a cell control tabbed to backward clears the header", async ({
    page,
  }) => {
    const table = await open(page);

    const upper = await tabBackward(page, table);

    const header = await box(table.locator("th").first());
    expect((await box(upper)).y).toBeGreaterThanOrEqual(
      header.y + header.height,
    );
    expect(await isOnTop(upper)).toBe(true);
  });

  test("a host's offset moves the header and the focus clearance", async ({
    page,
  }) => {
    const table = await open(page);
    const header = table.locator("th").first();
    await page.evaluate((offset) => {
      document.documentElement.style.setProperty(
        "--yart-sticky-offset",
        `${offset}px`,
      );
    }, HOST_HEADER_PX);

    await scrollTo(table.locator("tbody tr").nth(MIDDLE_ROW), 200);
    expect((await box(header)).y).toBeCloseTo(HOST_HEADER_PX, 0);

    const upper = await tabBackward(page, table, HOST_HEADER_PX);
    const stuck = await box(header);
    expect((await box(upper)).y).toBeGreaterThanOrEqual(stuck.y + stuck.height);
  });

  test("the clearance follows the padding token, on focusable elements only", async ({
    page,
  }) => {
    const table = await open(page);
    const margins = await middleCell(table).evaluate((cell) => {
      const button = document.createElement("button");
      const text = document.createElement("span");
      cell.replaceChildren(button, text);
      const margin = (element: Element) =>
        getComputedStyle(element).scrollMarginTop;
      const before = margin(button);
      document.documentElement.style.setProperty("--yart-space-3", "2rem");
      return { before, after: margin(button), text: margin(text) };
    });

    // Twice the header's padding, plus four ems of the base font size.
    expect(margins).toEqual({ before: "88px", after: "128px", text: "0px" });
  });

  test("content with a z-index in a cell stays under the header", async ({
    page,
  }) => {
    const table = await open(page);
    await middleCell(table).evaluate((cell) => {
      const badge = document.createElement("div");
      Object.assign(badge.style, {
        position: "relative",
        zIndex: "5",
        height: "40px",
      });
      cell.replaceChildren(badge);
    });

    await scrollTo(middleCell(table), 4);

    expect(await isOnTop(table.locator("th").first())).toBe(true);
  });

  test("absolute content in a cell is placed inside the table", async ({
    page,
  }) => {
    const table = await open(page);
    const cell = middleCell(table);
    await cell.evaluate((element) => {
      const badge = document.createElement("div");
      badge.textContent = "New";
      Object.assign(badge.style, {
        position: "absolute",
        insetBlockStart: "0",
      });
      element.replaceChildren(badge);
    });

    expect((await box(cell.locator("div"))).y).toBeGreaterThanOrEqual(
      (await box(table)).y,
    );
  });

  test("a host header with a z-index stays above the table's", async ({
    page,
  }) => {
    const table = await open(page);
    await page.evaluate(() => {
      const bar = document.createElement("div");
      bar.id = "host-header";
      Object.assign(bar.style, {
        position: "fixed",
        insetBlockStart: "0",
        insetInline: "0",
        height: "60px",
        zIndex: "1",
      });
      document.body.prepend(bar);
    });

    await scrollTo(table.locator("tbody tr").nth(MIDDLE_ROW), 200);

    expect(await isOnTop(page.locator("#host-header"))).toBe(true);
  });

  test("a table inside a cell gets no sticky header", async ({ page }) => {
    const table = await open(page);
    await middleCell(table).evaluate((cell) => {
      const inner = document.createElement("table");
      const header = document.createElement("th");
      header.textContent = "Inner";
      inner.createTHead().insertRow().append(header);
      cell.replaceChildren(inner);
    });

    await expect(middleCell(table).locator("th")).toHaveCSS(
      "position",
      "static",
    );
  });

  test("a table that has not opted in keeps the old layout", async ({
    page,
  }) => {
    const table = await open(page);
    const scroller = table.locator("..");
    await expect(scroller).toHaveClass(STICKY_CLASS);
    await scroller.evaluate((element) => {
      element.classList.remove("yart-DataTable__stickyHeader");
    });
    await middleCell(table).evaluate((cell) => {
      cell.replaceChildren(document.createElement("button"));
    });

    await expect(scroller).toHaveCSS("overflow", "hidden");
    await expect(table).toHaveCSS("border-collapse", "collapse");
    await expect(middleCell(table).locator("button")).toHaveCSS(
      "scroll-margin-top",
      "0px",
    );
    await scrollTo(table.locator("tbody tr").nth(MIDDLE_ROW), 200);
    expect((await box(table.locator("th").first())).y).toBeLessThan(0);
  });

  test("a flex column host of fixed height still holds the table", async ({
    page,
  }) => {
    const table = await open(page);

    const { host, container } = await table.evaluate((element) => {
      const scroller = element.parentElement!;
      const parent = scroller.parentElement!;
      Object.assign(parent.style, {
        display: "flex",
        flexDirection: "column",
        height: "600px",
      });
      return {
        host: parent.getBoundingClientRect().height,
        container: scroller.getBoundingClientRect().height,
      };
    });

    expect(container).toBeLessThan(host);
  });

  test("a grid host is not widened by pixel column widths", async ({
    page,
  }) => {
    const table = await open(page);

    const { host, container } = await table.evaluate((element) => {
      const scroller = element.parentElement!;
      const parent = scroller.parentElement!;
      parent.style.display = "grid";
      parent.style.gridTemplateColumns = "1fr";
      for (const cell of element.querySelectorAll("th"))
        cell.style.width = "400px";
      return {
        host: parent.getBoundingClientRect().width,
        container: scroller.getBoundingClientRect().width,
      };
    });

    expect(container).toBeLessThanOrEqual(host);
  });
});

test.describe("at phone width", () => {
  test.use({ viewport: { width: 412, height: 823 } });

  test("the header scrolls away and the table still scrolls sideways", async ({
    page,
  }) => {
    const table = await open(page);
    const header = table.locator("th").first();
    const scroller = table.locator("..");

    await scrollTo(table.locator("tbody tr").nth(MIDDLE_ROW), 200);

    expect((await box(header)).y).toBeLessThan(0);
    // Not the first, which is pinned and so sticky sideways.
    await expect(table.locator("th").last()).toHaveCSS("position", "static");
    await expect(scroller).toHaveCSS("overflow-x", "auto");
    await expect(scroller).toHaveAttribute("tabindex", "0");
    const scrolled = await scroller.evaluate((element) => {
      element.scrollLeft = 100;
      return element.scrollLeft;
    });
    expect(scrolled).toBe(100);
  });
});
