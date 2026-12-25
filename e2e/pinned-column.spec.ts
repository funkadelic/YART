import { expect, test, type Locator, type Page } from "@playwright/test";

// The first column stays put while the table scrolls sideways, which takes a
// layout engine to show.

// The wait the other end-to-end specs declare for the multi-megabyte dataset.
const DATASET_READY_TIMEOUT_MS = 20_000;

// Restated from the subject so this file cannot pass for whatever it holds.
const LOCALE_STORAGE_KEY = "yart-locale";
const PIN_SHARE_OF_SCROLLER = 0.45;

const PHONE_HEIGHT = 823;
const PAGES = ["/", "/movies.html"];
const LOCALES = [
  { id: "en", rtl: false },
  { id: "ar-XB", rtl: true },
];

test.use({ viewport: { width: 412, height: PHONE_HEIGHT } });

/** An rgb() color carries no alpha, so it hides what passes beneath. */
const OPAQUE = /^rgb\(/;

/** The element's own background. */
const background = (target: Locator) =>
  target.evaluate((node) => getComputedStyle(node).backgroundColor);

/** Loads a page in a catalog and waits for its rows. */
async function open(page: Page, path: string, locale: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }: { key: string; value: string }) => {
      window.localStorage.setItem(key, value);
    },
    { key: LOCALE_STORAGE_KEY, value: locale },
  );
  await page.goto(path);
  await expect(page.locator("tbody tr").first()).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
}

/** How far the control reaches under the pinned header cell; negative is clear. */
function underPin(button: Locator, rtl: boolean): Promise<number> {
  return button.evaluate((node, isRtl) => {
    const pin = node.closest("tr")!.firstElementChild!.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    return isRtl ? box.right - pin.left : pin.right - box.left;
  }, rtl);
}

// Only a sliver, since Chromium scrolls by itself once little of a control shows.
const HIDDEN_PX = 8;

/** Scrolls so the pinned cell covers the control's leading edge. */
async function tuckUnderPin(button: Locator, rtl: boolean): Promise<void> {
  await button.evaluate(
    (node, { isRtl, hidden }) => {
      const scroller = node.closest("table")!.parentElement!;
      const pin = node
        .closest("tr")!
        .firstElementChild!.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      scroller.scrollLeft += isRtl
        ? box.right - hidden - pin.left
        : box.left + hidden - pin.right;
    },
    { isRtl: rtl, hidden: HIDDEN_PX },
  );
}

for (const path of PAGES) {
  for (const { id, rtl } of LOCALES) {
    test.describe(`${path} in ${id}`, () => {
      test("keeps the first column at the start edge, opaque", async ({
        page,
      }) => {
        await open(page, path, id);
        const scroller = page.locator("table").locator("..");
        // Past the far end in either direction; the engine clamps it.
        const scrolled = await scroller.evaluate((node, isRtl) => {
          node.scrollLeft = isRtl ? -node.scrollWidth : node.scrollWidth;
          return Math.abs(node.scrollLeft);
        }, rtl);
        expect(scrolled).toBeGreaterThan(0);

        const frame = (await scroller.boundingBox())!;
        const header = page.locator("thead th").first();
        const cell = page.locator("tbody td").first();
        // At rest first; hovered, the row's own rule paints the cell.
        expect(await background(cell)).toMatch(OPAQUE);
        await cell.hover();
        expect(await background(cell)).toMatch(OPAQUE);

        for (const pinned of [header, cell]) {
          const box = (await pinned.boundingBox())!;
          // Within the scroller's one pixel border.
          const offset = rtl
            ? frame.x + frame.width - (box.x + box.width)
            : box.x - frame.x;
          expect(Math.abs(offset)).toBeLessThanOrEqual(1.5);

          const onTop = await pinned.evaluate((node) => {
            const own = node.getBoundingClientRect();
            return node.contains(
              document.elementFromPoint(
                own.left + own.width / 2,
                own.top + own.height / 2,
              ),
            );
          });
          expect(onTop).toBe(true);
          expect(await background(pinned)).toMatch(OPAQUE);
        }
      });

      test("scrolls a focused sort button clear of the pinned cell", async ({
        page,
      }) => {
        await open(page, path, id);
        const buttons = page.locator("thead button");
        const count = await buttons.count();

        // The second and third columns can always be scrolled under the cell.
        for (const index of [1, 2]) {
          for (const [from, key] of [
            [index - 1, "Tab"],
            [index + 1, "Shift+Tab"],
          ] as const) {
            await buttons.nth(from).focus();
            await tuckUnderPin(buttons.nth(index), rtl);
            expect(await underPin(buttons.nth(index), rtl)).toBeGreaterThan(0);

            await page.keyboard.press(key);

            await expect(buttons.nth(index)).toBeFocused();
            expect(await underPin(buttons.nth(index), rtl)).toBeLessThan(0);
          }
        }

        // Back into the pinned column, which is in view wherever the table is.
        const scroller = page.locator("table").locator("..");
        await buttons.nth(1).focus();
        const kept = await scroller.evaluate((node, isRtl) => {
          node.scrollLeft = isRtl ? -40 : 40;
          return node.scrollLeft;
        }, rtl);
        await page.keyboard.press("Shift+Tab");
        await expect(buttons.first()).toBeFocused();
        expect(await scroller.evaluate((node) => node.scrollLeft)).toBe(kept);

        // Then every later one in turn, from the start of the row.
        for (let index = 1; index < count; index++) {
          await page.keyboard.press("Tab");
          await expect(buttons.nth(index)).toBeFocused();
          expect(await underPin(buttons.nth(index), rtl)).toBeLessThan(0);
        }
      });
    });
  }
}

test("a pointer press on a sort button does not move the table", async ({
  page,
}) => {
  await open(page, "/", "en");
  const scroller = page.locator("table").locator("..");
  await scroller.evaluate((node) => {
    node.scrollLeft = 120;
  });
  const button = page.locator("thead button").nth(1);
  await tuckUnderPin(button, false);
  const before = await scroller.evaluate((node) => node.scrollLeft);
  const box = (await button.boundingBox())!;

  // Pressed and held, so no re-sort has resized the table yet.
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
  await page.mouse.down();

  await expect(button).toBeFocused();
  expect(await scroller.evaluate((node) => node.scrollLeft)).toBe(before);
  await page.mouse.up();
});

// The package ships no box-sizing reset, so the cap must hold without the demo's.
for (const sizing of ["border-box", "content-box"]) {
  test(`a long name stays within the cap at 360px under ${sizing}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: PHONE_HEIGHT });
    await open(page, "/?q=Masakkavundan", "ar-XB");
    // Later than the demo's rule and as weak, so it replaces only that. A
    // constructed sheet, because the page's CSP refuses a style element.
    await page.evaluate((value) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`* { box-sizing: ${value}; }`);
      document.adoptedStyleSheets = [sheet];
    }, sizing);

    const sizes = await page
      .locator("tbody td")
      .first()
      .evaluate((cell) => ({
        cell: cell.getBoundingClientRect().width,
        clipped: cell.scrollWidth - cell.clientWidth,
        scroller: cell.closest("table")!.parentElement!.clientWidth,
      }));
    expect(sizes.cell).toBeLessThanOrEqual(
      sizes.scroller * PIN_SHARE_OF_SCROLLER + 1,
    );
    expect(sizes.clipped).toBeLessThanOrEqual(0);

    // The widest buttons, against the widest the pinned column gets.
    const buttons = page.locator("thead button");
    const count = await buttons.count();
    await buttons.first().focus();
    for (let index = 1; index < count; index++) {
      await page.keyboard.press("Tab");
      await expect(buttons.nth(index)).toBeFocused();
      expect(await underPin(buttons.nth(index), true)).toBeLessThan(0);
    }
  });
}
