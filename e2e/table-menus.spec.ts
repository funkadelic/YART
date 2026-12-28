import { expect, test, type Locator, type Page } from "@playwright/test";

/** The menus over the table, whose closing rules need a real engine's events. */

// The wait the other end-to-end specs declare for the multi-megabyte dataset.
const DATASET_READY_TIMEOUT_MS = 20_000;

// Restated from the subject so this file cannot pass for whatever it holds.
const LOCALE_STORAGE_KEY = "yart-locale";
/** Longer than a typed bound waits before it applies. */
const PAST_THE_DEBOUNCE_MS = 400;

const WIDE = { width: 1280, height: 900 };
const PHONE = { width: 320, height: 700 };

/** Its first chip is long, so the later ones clear an open filter menu. */
const FILTERED =
  "/?filter.country=Saint+Helena%2C+Ascension%2C+and+Tristan+da+Cunha&filter.capital=admin";

test.use({ viewport: WIDE });

/** Loads a page and waits for its table or its empty message. */
async function load(page: Page, path = "/", locale = "en"): Promise<void> {
  await page.addInitScript(
    ({ key, value }: { key: string; value: string }) => {
      window.localStorage.setItem(key, value);
    },
    { key: LOCALE_STORAGE_KEY, value: locale },
  );
  await page.goto(path);
  await expect(menus(page)).toHaveCount(3, {
    timeout: DATASET_READY_TIMEOUT_MS,
  });
}

/** The three menus, without the disclosures inside them. */
const menus = (page: Page): Locator =>
  page.locator("details:not(details details)");

/** The panel of whichever menu is open. */
const panel = (page: Page): Locator => page.locator("details[open] > div");

const summary = (page: Page, name: string): Locator =>
  page.locator("summary", { hasText: name });

const minimum = (page: Page): Locator =>
  page.getByRole("spinbutton", { name: "Minimum" });

const chip = (page: Page, name: string): Locator =>
  page.getByRole("button", { name });

/** Opens the population range, ready for a minimum. */
async function openRange(page: Page): Promise<void> {
  await summary(page, "Filters").click();
  await summary(page, "Filter by Population").click();
}

/**
 * Enters a minimum that has yet to apply. In one step and last before a press,
 * because it applies by itself after 150 ms.
 */
async function enterMinimum(page: Page): Promise<void> {
  await minimum(page).fill("5000000");
}

/** The middle of an element that is on screen. */
async function center(locator: Locator): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = (await locator.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

test("Escape closes a menu and a second press opens nothing", async ({
  page,
}) => {
  await load(page);
  await summary(page, "Sort").click();
  await page.getByRole("combobox", { name: "Sort column 1" }).focus();

  await page.keyboard.press("Escape");

  await expect(panel(page)).toHaveCount(0);
  await expect(summary(page, "Sort")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
});

test("a click outside closes a menu, and one inside does not", async ({
  page,
}) => {
  await load(page);
  await summary(page, "Columns").click();
  // The panel's own padding.
  await panel(page).click({ position: { x: 3, y: 3 } });
  await expect(panel(page)).toBeVisible();

  await page.getByRole("heading", { level: 1 }).click();
  await expect(panel(page)).toHaveCount(0);

  // The search box takes the press, and another menu's button swaps them.
  await summary(page, "Columns").click();
  await page.getByRole("textbox", { name: "Search" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Search" })).toBeFocused();
  await summary(page, "Columns").click();
  await summary(page, "Sort").click();
  await expect(panel(page)).toHaveCount(1);
  await expect(
    page.getByRole("combobox", { name: "Sort column 1" }),
  ).toBeVisible();
});

test("Tab past the last control closes a menu", async ({ page }) => {
  await load(page);
  await summary(page, "Sort").focus();
  await page.keyboard.press("Enter");
  const column = page.getByRole("combobox", { name: "Sort column 1" });
  await expect(column).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(column).toBeFocused();

  await page.keyboard.press("Tab");

  await expect(summary(page, "Columns")).toBeFocused();
  await expect(panel(page)).toHaveCount(0);
});

test("a slider dragged out of the panel leaves the menu open", async ({
  page,
}) => {
  await load(page);
  await summary(page, "Columns").click();
  const slider = page.getByRole("slider", { name: "Width of City" });
  const before = Number(await slider.inputValue());
  const from = await center(slider);
  const box = (await panel(page).boundingBox())!;

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 80, from.y, { steps: 6 });
  await page.mouse.up();

  await expect
    .poll(async () => Number(await slider.inputValue()))
    .toBeGreaterThan(before);
  await page.waitForTimeout(100);
  await expect(panel(page)).toBeVisible();

  // The next click outside is an ordinary one.
  await page.getByRole("heading", { level: 1 }).click();
  await expect(panel(page)).toHaveCount(0);
});

test("a bound typed just before a click elsewhere still applies", async ({
  page,
}) => {
  await load(page, "/?filter.country=Japan");
  await openRange(page);
  await enterMinimum(page);

  await page.getByRole("heading", { level: 1 }).click();

  await expect(page).toHaveURL(
    "/?filter.country=Japan&filter.population=min.5000000",
  );
});

test("a slow press on a chip clears it and drops a bound typed before", async ({
  page,
}) => {
  await load(page, FILTERED);
  await openRange(page);
  const capital = chip(page, "Clear Capital: admin");
  const at = await center(capital);

  await capital.hover();
  await enterMinimum(page);
  await page.mouse.down();
  await page.waitForTimeout(PAST_THE_DEBOUNCE_MS);
  // Held, the chip neither moves nor loses the menu it was pressed over.
  expect(await center(capital)).toEqual(at);
  await expect(minimum(page)).toHaveValue("5000000");
  await page.mouse.up();

  await expect(capital).toHaveCount(0);
  await page.waitForTimeout(PAST_THE_DEBOUNCE_MS);
  expect(new URL(page.url()).searchParams.toString()).toBe(
    "filter.country=Saint+Helena%2C+Ascension%2C+and+Tristan+da+Cunha",
  );
  await expect(summary(page, "Filters")).toBeFocused();
  await expect(panel(page)).toHaveCount(0);
});

test("a press on a chip released elsewhere clears nothing and applies the bound", async ({
  page,
}) => {
  await load(page, FILTERED);
  await openRange(page);

  await chip(page, "Clear Capital: admin").hover();
  await enterMinimum(page);
  await page.mouse.down();
  await page.waitForTimeout(PAST_THE_DEBOUNCE_MS);
  await expect(page).toHaveURL(FILTERED);
  const { x, y } = await center(page.getByRole("heading", { level: 1 }));
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.up();

  await expect(page).toHaveURL(`${FILTERED}&filter.population=min.5000000`);
});

test.describe("by touch", () => {
  test.use({ hasTouch: true });

  test("a tap on a chip clears it and drops a bound typed before", async ({
    page,
  }) => {
    await load(page, FILTERED);
    await openRange(page);
    const { x, y } = await center(chip(page, "Clear Capital: admin"));

    await enterMinimum(page);
    await page.touchscreen.tap(x, y);

    await expect(chip(page, "Clear Capital: admin")).toHaveCount(0);
    await page.waitForTimeout(PAST_THE_DEBOUNCE_MS);
    await expect(page).not.toHaveURL(/population/);
  });

  test("a touch held past the pause does the same", async ({ page }) => {
    await load(page, FILTERED);
    await openRange(page);
    const point = await center(chip(page, "Clear Capital: admin"));
    const session = await page.context().newCDPSession(page);

    await enterMinimum(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point],
    });
    // Under the half second that turns it into a long press.
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(FILTERED);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });

    await expect(chip(page, "Clear Capital: admin")).toHaveCount(0);
    await page.waitForTimeout(PAST_THE_DEBOUNCE_MS);
    await expect(page).not.toHaveURL(/population/);
  });
});

for (const locale of ["en", "ar-XB"]) {
  test(`the search box shares a row with the menus only where they fit in ${locale}`, async ({
    page,
  }) => {
    /** The search box and the last menu's button, by their edges. */
    const boxes = async () => {
      const search = await page.locator("main input[type=text]").boundingBox();
      const last = await menus(page).last().boundingBox();
      return { search: search!, last: last! };
    };
    await page.setViewportSize(WIDE);
    await load(page, "/", locale);

    const wide = await boxes();
    expect(wide.last.y).toBe(wide.search.y);
    expect(wide.last.height).toBe(wide.search.height);
    expect(wide.last.x > wide.search.x).toBe(locale === "en");

    await page.setViewportSize(PHONE);
    const phone = await boxes();
    expect(phone.last.y).toBeGreaterThanOrEqual(
      phone.search.y + phone.search.height,
    );
  });

  test(`a menu stays inside a narrow container on a wide screen in ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await load(page, "/", locale);
    await page
      .locator("main")
      .evaluate((el) => (el.style.inlineSize = "24rem"));

    for (const menu of await menus(page).all()) {
      await menu.locator("> summary").click();
      const fits = await panel(page).evaluate((el) => {
        const own = el.getBoundingClientRect();
        const host = document.querySelector("main")!.getBoundingClientRect();
        return own.left >= host.left && own.right <= host.right;
      });
      expect(fits).toBe(true);
      await page.keyboard.press("Escape");
    }
  });

  test(`an open menu follows its container as it narrows in ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await load(page, "/", locale);
    await menus(page).last().locator("> summary").click();
    const main = page.locator("main");

    await main.evaluate((el) => (el.style.inlineSize = "24rem"));

    await expect
      .poll(async () => {
        const own = (await panel(page).boundingBox())!;
        const host = (await main.boundingBox())!;
        return own.x >= host.x && own.x + own.width <= host.x + host.width;
      })
      .toBe(true);
  });

  for (const viewport of [WIDE, PHONE]) {
    test(`each menu opens over the table at ${viewport.width} px in ${locale}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      // Two chips on, so there is a row for the panel to cover.
      await load(
        page,
        "/?filter.country=Japan&filter.population=min.1000",
        locale,
      );
      const table = page.locator("table");
      const top = () =>
        table.evaluate((el) => el.getBoundingClientRect().top + scrollY);
      const closed = await top();

      for (const menu of await menus(page).all()) {
        await menu.locator("> summary").click();
        await expect(panel(page)).toHaveCount(1);
        // In full, with the first column's values listed.
        const nested = page.locator("details details > summary");
        if ((await nested.count()) > 0) await nested.first().click();
        await expect(page.locator("fieldset").first()).toBeVisible();

        expect(await top()).toBe(closed);
        const box = await panel(page).evaluate((el) => {
          const { left, right } = el.getBoundingClientRect();
          return { left, right, width: document.documentElement.clientWidth };
        });
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(box.width);
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth).toBe(clientWidth);

        // Nothing of the table paints over it, the stuck or pinned cells least.
        const covered = await panel(page).evaluate((el) => {
          const edge = el.getBoundingClientRect();
          const cells = [...document.querySelectorAll("th, td")];
          return cells.filter((cell) => {
            const cellBox = cell.getBoundingClientRect();
            const x = cellBox.left + cellBox.width / 2;
            const y = cellBox.top + cellBox.height / 2;
            const over =
              x > edge.left &&
              x < edge.right &&
              y > edge.top &&
              y < edge.bottom;
            const hit = over ? document.elementFromPoint(x, y) : null;
            return hit !== null && !el.contains(hit);
          }).length;
        });
        expect(covered).toBe(0);
        await page.keyboard.press("Escape");
        await expect(panel(page)).toHaveCount(0);
      }
    });
  }
}
