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

/** The width panel's disclosure, the last on the page in every catalog. */
function panel(page: Page): Locator {
  return page.locator("details").last();
}

/** Opens the width panel by keyboard and waits for its sliders. */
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

  await page.getByText("Column widths").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("slider")).toHaveCount(before.cells.length);
  await page.keyboard.press("Tab");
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

  await page.getByText("Columns", { exact: true }).click();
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
