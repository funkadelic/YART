import { expect, test, type Page } from "@playwright/test";

// Saved column widths, read from real layout boxes.

// The wait the other end-to-end specs declare for the multi-megabyte dataset.
const DATASET_READY_TIMEOUT_MS = 20_000;

// Restated from the subject so this file cannot pass for whatever it holds.
const CITIES_STORAGE_KEY = "yart-column-widths-cities";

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

test.use({ viewport: { width: 1280, height: 900 } });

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
  await expect(page.locator("tbody tr").first()).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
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

  const { cells } = await measure(page);
  expect(Math.max(...cells) - Math.min(...cells)).toBeLessThanOrEqual(1);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 412, height: 823 } });

  test("the cities page opens at its saved sizes", async ({ page }) => {
    await open(page, "/");

    const { cells } = await measure(page);
    expect(Math.abs(cells[1]! - COUNTRY_SIZE)).toBeLessThanOrEqual(1);
    const scroller = await page
      .locator("table")
      .evaluate((table) => table.parentElement!.clientWidth);
    expect(cells[0]!).toBeLessThanOrEqual(scroller * 0.45 + 0.5);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  });
});
