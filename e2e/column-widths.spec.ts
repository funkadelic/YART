import { expect, test, type Locator, type Page } from "@playwright/test";

// Column widths set, saved and reset, read from real layout boxes.

// The wait the other end-to-end specs declare for the multi-megabyte dataset.
const DATASET_READY_TIMEOUT_MS = 20_000;

// Restated from the subject so this file cannot pass for whatever it holds.
const CITIES_STORAGE_KEY = "yart-column-widths-cities";
const LOCALE_STORAGE_KEY = "yart-locale";
/** The most of the scroller the pinned column may take. */
const PIN_SHARE_OF_SCROLLER = 0.45;
/** The smallest target a pointer can be asked to hit. */
const TARGET_PX = 24;
/** The narrowest a resize leaves a column, 6rem. */
const MIN_COLUMN_PX = 96;
/** How far the drag cases move the pointer. */
const DRAG_PX = 60;

/** One viewport for each of the two layouts. */
const WIDE = { width: 1280, height: 900 };
const PHONE = { width: 412, height: 823 };

/** Uneven, so an even layout cannot pass for them. */
const CITY_SHARES = [
  { columnId: "name", share: 34 },
  { columnId: "country", share: 26 },
  { columnId: "capital", share: 14 },
  { columnId: "countryIso3", share: 10 },
  { columnId: "population", share: 16 },
];

const COUNTRY_SIZE = 240;

/** The pinned column's size is past its cap on a phone. */
const CITY_SIZES = [
  { columnId: "name", size: 300 },
  { columnId: "country", size: COUNTRY_SIZE },
];

test.use({ viewport: WIDE });

/** Saves the city widths before any script runs, then loads a page. */
async function open(page: Page, path: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }: { key: string; value: string }) => {
      window.localStorage.setItem(key, value);
    },
    {
      key: CITIES_STORAGE_KEY,
      // The film ids would skew a films page that read the wrong key.
      value: JSON.stringify({
        wide: [
          ...CITY_SHARES,
          { columnId: "title", share: 40 },
          { columnId: "year", share: 10 },
        ],
        narrow: CITY_SIZES,
      }),
    },
  );
  await page.goto(path);
  await waitForRows(page);
}

/** Waits until the dataset's rows are on screen. */
async function waitForRows(page: Page): Promise<void> {
  await expect(page.locator("tbody tr").first()).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
}

/** Loads a page with nothing saved. */
async function load(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await waitForRows(page);
}

/** Reloads, keeping whatever the page saved. */
async function reload(page: Page): Promise<void> {
  await page.reload();
  await waitForRows(page);
}

/** The column menu, the last disclosure on the page in every catalog. */
function panel(page: Page): Locator {
  return page.locator("details").last();
}

/** Opens the column menu by keyboard and waits for its sliders. */
async function openPanel(page: Page): Promise<Locator> {
  await panel(page).locator("summary").press("Enter");
  const sliders = page.getByRole("slider");
  await expect(sliders.first()).toBeVisible();
  return sliders;
}

/** Presses one key on a control a number of times. */
async function pressTimes(
  control: Locator,
  key: string,
  times: number,
): Promise<void> {
  for (let press = 0; press < times; press += 1) await control.press(key);
}

/** Every header cell is as wide as expected, within a pixel. */
async function expectCells(
  page: Page,
  expected: readonly number[],
): Promise<void> {
  const { cells } = await measure(page);
  expect(cells).toHaveLength(expected.length);
  expected.forEach((width, position) => {
    expect(
      Math.abs(cells[position]! - width),
      `column ${position}`,
    ).toBeLessThanOrEqual(1);
  });
}

/** The columns share the table evenly, within a pixel. */
async function expectEven(page: Page): Promise<void> {
  const { cells } = await measure(page);
  expect(Math.max(...cells) - Math.min(...cells)).toBeLessThanOrEqual(1);
}

/** Every slider is big enough to hit. */
async function expectTargets(sliders: Locator): Promise<void> {
  for (const slider of await sliders.all()) {
    const box = (await slider.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(TARGET_PX);
    expect(box.height).toBeGreaterThanOrEqual(TARGET_PX);
  }
}

/** How far the document overflows sideways. */
function pageOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
}

/** The drag handles on the header cells. */
function handles(page: Page): Locator {
  return page.locator("thead th span[aria-hidden]");
}

/** The middle of an element that is on screen. */
async function center(locator: Locator): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = (await locator.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

/** Presses on one point, moves in steps to another and releases there. */
async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Drags the first handle sideways by a number of pixels. */
async function dragFirst(page: Page, by: number): Promise<void> {
  const from = await center(handles(page).first());
  await drag(page, from, { x: from.x + by, y: from.y });
}

/** The table's width and each header cell's, in pixels. */
function measure(page: Page): Promise<{ table: number; cells: number[] }> {
  return page.locator("table").evaluate((table: HTMLTableElement) => ({
    table: table.getBoundingClientRect().width,
    cells: [...table.tHead!.rows[0]!.cells].map(
      (cell) => cell.getBoundingClientRect().width,
    ),
  }));
}

test("the cities page opens at its saved widths", async ({ page }) => {
  await open(page, "/");

  // The header is stuck in this layout, which changes how borders are drawn.
  await expect(page.locator("thead th").first()).toHaveCSS(
    "position",
    "sticky",
  );
  const { table, cells } = await measure(page);
  expect(cells).toHaveLength(CITY_SHARES.length);
  CITY_SHARES.forEach(({ columnId, share }, position) => {
    expect(
      Math.abs(cells[position]! - (table * share) / 100),
      columnId,
    ).toBeLessThanOrEqual(1);
  });
});

test("the films page ignores the widths saved for cities", async ({ page }) => {
  await open(page, "/movies.html");

  await expectEven(page);
});

test("the keyboard alone widens a column, and a reload keeps it", async ({
  page,
}) => {
  await load(page, "/");
  const before = await measure(page);

  await panel(page).locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("slider")).toHaveCount(before.cells.length);
  // Past a checkbox per column.
  for (let stop = 0; stop <= before.cells.length; stop += 1) {
    await page.keyboard.press("Tab");
  }
  const city = page.getByRole("slider", { name: "Width of City" });
  await expect(city).toBeFocused();
  await pressTimes(city, "ArrowRight", 5);

  const after = await measure(page);
  const gained = after.cells[0]! - before.cells[0]!;
  expect(gained).toBeGreaterThan(10);
  expect(
    Math.abs(before.cells[1]! - after.cells[1]! - gained),
  ).toBeLessThanOrEqual(1);
  before.cells.slice(2).forEach((width, position) => {
    expect(Math.abs(after.cells[position + 2]! - width)).toBeLessThanOrEqual(1);
  });
  expect(Math.abs(after.table - before.table)).toBeLessThanOrEqual(1);
  await expect(page).toHaveURL("/");

  await reload(page);
  await expectCells(page, after.cells);
});

test("a width set in one tab reaches another, on the same page only", async ({
  context,
  page,
}) => {
  await load(page, "/");
  const [twin, films] = [await context.newPage(), await context.newPage()];
  await load(twin, "/");
  await load(films, "/movies.html");

  await openPanel(page);
  await pressTimes(
    page.getByRole("slider", { name: "Width of City" }),
    "ArrowRight",
    5,
  );

  const { cells } = await measure(page);
  await expect(async () => expectCells(twin, cells)).toPass();
  await expectEven(films);
});

test("one click on a slider's track moves its column", async ({ page }) => {
  await load(page, "/");
  const sliders = await openPanel(page);
  await expectTargets(sliders);
  const before = await measure(page);

  const city = page.getByRole("slider", { name: "Width of City" });
  const box = (await city.boundingBox())!;
  await city.click({ position: { x: box.width - 3, y: box.height / 2 } });

  expect((await measure(page)).cells[0]!).toBeGreaterThan(
    before.cells[0]! + 10,
  );
});

test("reset evens the columns out for good", async ({ page }) => {
  await load(page, "/");
  await openPanel(page);
  await pressTimes(
    page.getByRole("slider", { name: "Width of City" }),
    "ArrowRight",
    5,
  );
  const widened = await measure(page);
  expect(widened.cells[0]! - widened.cells[1]!).toBeGreaterThan(10);

  const reset = page.getByRole("button", { name: "Reset column widths" });
  await reset.press("Enter");

  await expectEven(page);
  await expect(reset).toBeFocused();
  await reload(page);
  await expectEven(page);
});

test("a column shown again has the width it was given", async ({ page }) => {
  await load(page, "/");
  await openPanel(page);
  await pressTimes(
    page.getByRole("slider", { name: "Width of Country", exact: true }),
    "ArrowRight",
    5,
  );
  const { cells } = await measure(page);

  const country = page.getByRole("checkbox", { name: "Country", exact: true });
  await country.uncheck();
  await expect(page.locator("thead th")).toHaveCount(cells.length - 1);
  await country.check();

  await expectCells(page, cells);
});

test("each dataset keeps its own widths", async ({ page }) => {
  /** Widens the first column and returns what every column then measures. */
  const widenFirst = async (column: string) => {
    await openPanel(page);
    await pressTimes(
      page.getByRole("slider", { name: `Width of ${column}` }),
      "ArrowRight",
      5,
    );
    return (await measure(page)).cells;
  };

  await load(page, "/movies.html");
  const evenFilms = (await measure(page)).cells;
  await load(page, "/");
  const cities = await widenFirst("City");

  await load(page, "/movies.html");
  await expectCells(page, evenFilms);
  const films = await widenFirst("Title");

  await load(page, "/");
  await expectCells(page, cities);
  await load(page, "/movies.html");
  await expectCells(page, films);
});

for (const { locale, rtl } of [
  { locale: "en", rtl: false },
  { locale: "ar-XB", rtl: true },
]) {
  test(`a phone and a desktop keep their own widths in ${locale}`, async ({
    page,
  }) => {
    // Only the locale is seeded, so a save that never happened cannot be hidden.
    await page.addInitScript(
      ({ key, value }: { key: string; value: string }) => {
        window.localStorage.setItem(key, value);
      },
      { key: LOCALE_STORAGE_KEY, value: locale },
    );
    await page.setViewportSize(PHONE);
    await load(page, "/");
    const raise = rtl ? "ArrowLeft" : "ArrowRight";
    const columnCount = await page.locator("thead th").count();
    const own = (await measure(page)).cells[1]!;

    // No slider for the pinned first column, so the first one is Country's.
    const sliders = await openPanel(page);
    await expect(sliders).toHaveCount(columnCount - 1);
    await expectTargets(sliders);
    await pressTimes(sliders.first(), raise, 10);

    const announced = Number(
      /\d+/.exec((await sliders.first().getAttribute("aria-valuetext"))!)![0],
    );
    const size = (await measure(page)).cells[1]!;
    expect(size).toBeGreaterThan(own + 40);
    expect(Math.abs(size - announced)).toBeLessThanOrEqual(1);
    expect(await pageOverflow(page)).toBe(0);

    // Scrolled to its far end, the first column is still at the near edge.
    const pin = await page.locator("table").evaluate((table, isRtl) => {
      const scroller = table.parentElement!;
      scroller.scrollLeft = (isRtl ? -1 : 1) * scroller.scrollWidth;
      const first = table.querySelector("th")!.getBoundingClientRect();
      const frame = scroller.getBoundingClientRect();
      return {
        scrolled: Math.abs(scroller.scrollLeft),
        offset: isRtl ? frame.right - first.right : first.left - frame.left,
        share: first.width / scroller.clientWidth,
      };
    }, rtl);
    expect(pin.scrolled).toBeGreaterThan(0);
    expect(Math.abs(pin.offset)).toBeLessThanOrEqual(1);
    expect(pin.share).toBeLessThanOrEqual(PIN_SHARE_OF_SCROLLER + 0.005);

    await reload(page);
    expect(
      Math.abs((await measure(page)).cells[1]! - size),
    ).toBeLessThanOrEqual(1);

    await page.setViewportSize(WIDE);
    await expectEven(page);
    const wideSliders = await openPanel(page);
    await expect(wideSliders).toHaveCount(columnCount);
    await pressTimes(wideSliders.nth(1), raise, 5);
    const wide = await measure(page);
    expect(wide.cells[1]! - wide.cells[0]!).toBeGreaterThan(10);

    await page.setViewportSize(PHONE);
    await expect(sliders).toHaveCount(columnCount - 1);
    expect(
      Math.abs((await measure(page)).cells[1]! - size),
    ).toBeLessThanOrEqual(1);
    await panel(page).getByRole("button").press("Enter");
    expect(Math.abs((await measure(page)).cells[1]! - own)).toBeLessThanOrEqual(
      1,
    );

    await page.setViewportSize(WIDE);
    await expect(sliders).toHaveCount(columnCount);
    await expectCells(page, wide.cells);
  });
}

for (const { locale, rtl } of [
  { locale: "en", rtl: false },
  { locale: "ar-XB", rtl: true },
]) {
  test.describe(`dragging a header edge in ${locale}`, () => {
    /** Toward the reading end, where a drag widens the column before it. */
    const toEnd = rtl ? -1 : 1;

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        ({ key, value }: { key: string; value: string }) => {
          window.localStorage.setItem(key, value);
        },
        { key: LOCALE_STORAGE_KEY, value: locale },
      );
      await load(page, "/?size=100");
    });

    test("trades width on a stuck header, and a reload keeps it", async ({
      page,
    }) => {
      await page
        .locator("tbody tr")
        .nth(50)
        .evaluate((row) => {
          window.scrollBy(0, row.getBoundingClientRect().top - 200);
        });
      const header = page.locator("thead th").first();
      expect((await header.boundingBox())!.y).toBeCloseTo(0, 0);
      // The next stuck cell would cover a handle that left its own.
      expect(
        await handles(page)
          .first()
          .evaluate((handle) => {
            const box = handle.getBoundingClientRect();
            return (
              document.elementFromPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
              ) === handle
            );
          }),
      ).toBe(true);
      const before = await measure(page);

      await dragFirst(page, DRAG_PX * toEnd);

      const expected = before.cells.map(
        (width, column) => width + ([DRAG_PX, -DRAG_PX][column] ?? 0),
      );
      await expectCells(page, expected);
      expect(
        Math.abs((await measure(page)).table - before.table),
      ).toBeLessThanOrEqual(1);
      await expect(page).toHaveURL("/?size=100");

      await reload(page);
      await expectCells(page, expected);
    });

    test("released over another column's button, sorts nothing", async ({
      page,
    }) => {
      const third = page.locator("thead th").nth(2).getByRole("button");
      const before = await measure(page);

      await drag(
        page,
        await center(handles(page).first()),
        await center(third),
      );

      // The drag ran, or the checks below would pass without one.
      const after = await measure(page);
      expect(after.cells[0]).toBeGreaterThan(before.cells[0]! + 1);

      await expect(page.locator("thead th[aria-sort]")).toHaveCount(0);
      await expect(page).toHaveURL("/?size=100");
    });

    test("stops at the narrowest the next column goes", async ({ page }) => {
      const before = await measure(page);

      await dragFirst(page, 2 * before.cells[1]! * toEnd);

      const after = await measure(page);
      expect(Math.abs(after.cells[1]! - MIN_COLUMN_PX)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.table - before.table)).toBeLessThanOrEqual(1);
      expect(
        await page.locator("table").evaluate((table) => {
          const scroller = table.parentElement!;
          return scroller.scrollWidth - scroller.clientWidth;
        }),
      ).toBe(0);
    });

    test("stores nothing for a click, and is not there on a phone", async ({
      page,
    }) => {
      const columnCount = await page.locator("thead th").count();
      await expect(handles(page)).toHaveCount(columnCount - 1);

      await handles(page).first().click();

      expect(
        await page.evaluate(
          (key) => window.localStorage.getItem(key),
          CITIES_STORAGE_KEY,
        ),
      ).toBeNull();
      await expectEven(page);

      await page.setViewportSize(PHONE);
      await expect(handles(page)).toHaveCount(0);
    });
  });
}

test("a dragged share shows on its slider, and Tab skips the handle", async ({
  page,
}) => {
  await load(page, "/");
  await dragFirst(page, DRAG_PX);
  const stored = await page.evaluate(
    (key) =>
      (
        JSON.parse(window.localStorage.getItem(key)!) as {
          wide: { columnId: string; share: number }[];
        }
      ).wide.find(({ columnId }) => columnId === "name")!.share,
    CITIES_STORAGE_KEY,
  );

  await openPanel(page);
  await expect(page.getByRole("slider", { name: "Width of City" })).toHaveValue(
    String(Math.round(stored)),
  );

  const sort = (name: string) =>
    page.locator("thead").getByRole("button", { name, exact: true });
  await sort("City").focus();
  await page.keyboard.press("Tab");
  await expect(sort("Country")).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: PHONE });

  test("the cities page opens at its saved sizes", async ({ page }) => {
    await open(page, "/");

    const { cells } = await measure(page);
    expect(Math.abs(cells[1]! - COUNTRY_SIZE)).toBeLessThanOrEqual(1);
    const scroller = await page
      .locator("table")
      .evaluate((table) => table.parentElement!.clientWidth);
    expect(cells[0]!).toBeLessThanOrEqual(scroller * 0.45 + 0.5);
    expect(await pageOverflow(page)).toBe(0);
  });
});
