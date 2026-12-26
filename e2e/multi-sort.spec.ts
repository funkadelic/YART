import { expect, test, type Page } from "@playwright/test";

/** Sorting by several columns, from the header, the panel and the address. */

// The engine fetches, parses and indexes the real dataset, as the other specs
// wait for.
const DATASET_READY_TIMEOUT_MS = 20_000;

/** The cities caption, ending in the given description of the sort. */
const captionOf = (sort: string) =>
  `City data with 50,250 entries, currently ${sort}`;

const TWO_SORTS = "/?sort=country&sort=-population";
const TWO_CAPTION = captionOf(
  "sorted by Country ascending, then by Population descending",
);

const header = (page: Page, name: string) =>
  page.getByRole("columnheader", { name, exact: true });

const headerButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

/** Waits for the table to show the caption with no sort still running. */
async function expectSorted(page: Page, caption: string): Promise<void> {
  await expect(page.getByRole("table")).toHaveAccessibleName(caption, {
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/** The position each sorted header shows, by column. */
const positions = (page: Page) =>
  page
    .locator("thead th")
    .evaluateAll((cells) =>
      cells.map(
        (cell) =>
          cell.querySelector('button > span[aria-hidden="true"]')
            ?.textContent ?? "",
      ),
    );

test("Shift+click and Shift+Enter build the order", async ({ page }) => {
  await page.goto("/");
  await expectSorted(page, captionOf("not sorted"));
  await headerButton(page, "Country").click({ modifiers: ["Shift"] });
  await headerButton(page, "Population").click({ modifiers: ["Shift"] });

  await expect(headerButton(page, "Population")).toBeFocused();
  await page.keyboard.press("Shift+Enter");

  await expectSorted(page, TWO_CAPTION);
  await expect(page).toHaveURL(TWO_SORTS);
  // One header carries the attribute, and each sorted one shows its place.
  await expect(header(page, "Country")).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await expect(page.locator("th[aria-sort]")).toHaveCount(1);
  expect(await positions(page)).toEqual(["", "1", "", "", "2"]);

  // A third press removes the second sort, and a plain click leaves one.
  await page.keyboard.press("Shift+Enter");
  await expect(page).toHaveURL("/?sort=country");
  await headerButton(page, "Population").click();
  await expect(page).toHaveURL("/?sort=population");
});

test("the keyboard alone sorts by two columns from the panel", async ({
  page,
}) => {
  await page.goto("/");
  await expectSorted(page, captionOf("not sorted"));

  await page.locator("summary", { hasText: /^Sort$/ }).focus();
  await page.keyboard.press("Enter");
  const first = page.getByRole("combobox", { name: "Sort column 1" });
  await expect(first).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  // Typing a choice's first letters picks it in a closed select.
  await page.keyboard.type("Country");
  await expect(first).toHaveValue("country");
  await expect(first).toBeFocused();

  // Its direction, then the second row.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const second = page.getByRole("combobox", { name: "Sort column 2" });
  await expect(second).toBeFocused();
  await page.keyboard.type("Population");
  await expect(second).toHaveValue("population");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Descending");

  await expectSorted(page, TWO_CAPTION);
  await expect(page).toHaveURL(TWO_SORTS);
  await expect(
    page.getByRole("combobox", { name: "Sort direction 2" }),
  ).toBeFocused();
});

test("a reload, Back and Forward keep both sorts", async ({ page }) => {
  await page.goto("/robots.txt");
  await page.goto(TWO_SORTS);
  await expectSorted(page, TWO_CAPTION);
  await page.reload();
  await expectSorted(page, TWO_CAPTION);
  await expect(page).toHaveURL(TWO_SORTS);

  await page.goBack();
  await expect(page).toHaveURL("/robots.txt");
  await page.goForward();

  await expectSorted(page, TWO_CAPTION);
  await expect(page).toHaveURL(TWO_SORTS);
  expect(await positions(page)).toEqual(["", "1", "", "", "2"]);

  // A traversal within the document reads the address again.
  await page.evaluate(() => {
    window.history.pushState(null, "", "/?sort=name");
    window.history.back();
  });
  await expect(page).toHaveURL(TWO_SORTS);
  await expectSorted(page, TWO_CAPTION);
});

test("a link with one sort opens as it did", async ({ page }) => {
  await page.goto("/?sort=-population");

  await expectSorted(page, captionOf("sorted by Population descending"));
  await expect(header(page, "Population")).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  expect(await positions(page)).toEqual(["", "", "", "", ""]);
  await expect(page).toHaveURL("/?sort=-population");
});

test("a second sort on a hidden column still applies", async ({ page }) => {
  const address = `${TWO_SORTS}&hide=population`;
  await page.goto("/?sort=country&hide=population");
  await expectSorted(page, captionOf("sorted by Country ascending"));
  const firstCity = page.locator("tbody tr").first().locator("td").first();
  const unbroken = await firstCity.textContent();

  await page.goto(address);

  await expectSorted(page, TWO_CAPTION);
  await expect(header(page, "Population")).toHaveCount(0);
  await expect(firstCity).not.toHaveText(unbroken ?? "");
  await page.locator("summary", { hasText: /^Sort$/ }).click();
  await expect(
    page.getByRole("combobox", { name: "Sort column 2" }),
  ).toHaveValue("population");
  await expect(page).toHaveURL(address);
});
