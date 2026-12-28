import { expect, test } from "@playwright/test";

/**
 * The application under a forced colors palette, which the accessibility engine
 * cannot reach: it reads the colors an author declared, and this is the mode
 * where the user agent throws those away. Delete the remap in src/index.css and
 * the theme segment assertion goes red, both segments falling back to Canvas.
 *
 * The box a browser draws behind text in this mode hides the chosen theme's
 * label, since this palette gives HighlightText and Canvas the same white.
 */

// The engine fetches the real multi-megabyte dataset over the preview server,
// so the wait matches the one the other end-to-end specs declare.
const DATASET_READY_TIMEOUT_MS = 20_000;

// What getComputedStyle reports for a color that paints nothing.
const TRANSPARENT = "rgba(0, 0, 0, 0)";

test.use({ forcedColors: "active" });

test("borders, the accent and the chosen theme segment survive forced colors", async ({
  page,
}) => {
  // A filter is on, so its chip is on screen.
  await page.goto("/?filter.country=Japan");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  // Driven in the dark theme, the side a remap written against the light block
  // alone would miss.
  const themeControl = page.getByRole("radiogroup", { name: "Theme" });
  await themeControl.getByText("Dark", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const rule = await page
    .locator("tbody td")
    .first()
    .evaluate((cell) => getComputedStyle(cell).borderBottomColor);
  const text = await page
    .locator("body")
    .evaluate((body) => getComputedStyle(body).color);

  // A separator painted with a background color instead of a border vanishes
  // here, and comes back as a color that paints nothing.
  expect(rule).not.toBe(TRANSPARENT);
  expect(rule).toBe(text);

  // The drag handle's edge, which only a border keeps on screen.
  const edge = await page
    .locator("thead th span[aria-hidden]")
    .first()
    .evaluate((handle) => {
      const { borderInlineEndColor, borderInlineEndWidth } = getComputedStyle(
        handle,
        "::after",
      );
      return { color: borderInlineEndColor, width: borderInlineEndWidth };
    });
  expect(edge).toEqual({ color: rule, width: "2px" });

  const summary = await page
    .locator("details summary")
    .first()
    .evaluate((control) => getComputedStyle(control).borderTopColor);
  expect(summary).toBe(rule);

  const clear = await page
    .getByRole("button", { name: "Clear Country: Japan" })
    .evaluate((control) => getComputedStyle(control).borderTopColor);
  expect(clear).toBe(rule);

  await page.getByText("Filters", { exact: true }).click();
  await page.getByText("Filter by Population").click();
  const numberBox = await page
    .getByRole("spinbutton", { name: "Minimum" })
    .evaluate((control) => getComputedStyle(control).borderTopColor);
  expect(numberBox).toBe(rule);

  // The open menu's edge, which is all that parts it from the table here.
  const panel = await page
    .locator("details[open] > div")
    .first()
    .evaluate((menu) => {
      const { borderTopColor, borderTopWidth, boxShadow } =
        getComputedStyle(menu);
      return { borderTopColor, borderTopWidth, boxShadow };
    });
  expect(panel).toEqual({
    borderTopColor: rule,
    borderTopWidth: "1px",
    boxShadow: "none",
  });

  const search = page.getByRole("textbox", { name: "Search" });
  await search.focus();

  // Highlight, against the CanvasText the rules are drawn in. Equal would mean
  // the accent never reached the palette, leaving a focused box like any other.
  const focused = await search.evaluate(
    (box) => getComputedStyle(box).borderTopColor,
  );
  expect(focused).not.toBe(rule);

  const segment = (name: string) =>
    themeControl
      .getByText(name, { exact: true })
      .evaluate((label) => getComputedStyle(label).backgroundColor);

  expect(await segment("Dark")).not.toBe(await segment("Light"));

  // No box behind the label, whose color would otherwise be the box's own.
  const adjust = await themeControl
    .getByText("Dark", { exact: true })
    .evaluate((label) =>
      getComputedStyle(label).getPropertyValue("forced-color-adjust"),
    );
  expect(adjust).toBe("none");
});
