import { expect, test } from "@playwright/test";

/**
 * The view restored from the address, across a real page load.
 *
 * Here the address is read by a document the browser actually navigated to,
 * serving the built bundle over a real server. The jsdom suite instead remounts
 * a component with a stubbed location, which keeps the module graph, the parsed
 * dataset and the runner's own history shim alive across the boundary it calls
 * a reload, so it can restore state that no returning reader would ever get.
 * The engine throws all of that away and starts from the query string and the
 * emitted assets, the way a reader following a pasted link does.
 */

// The engine fetches the real multi-megabyte dataset asset over the preview
// server, parses and indexes it. The jsdom suite pays none of that, because it
// runs against a fixture. Set high on purpose to cover that work, not as a
// flake allowance.
const DATASET_READY_TIMEOUT_MS = 20_000;

// Every value differs from its default, so the serializer keeps all four and
// the write guard finds the incoming query already canonical. The term is
// chosen for its size, because "tokyo" matches two rows and renders no
// pagination at all, while this one matches enough to page through.
const RESTORED_ADDRESS = "/?q=san&sort=-population&page=2&size=25";

// The number of rows the term matches in the committed dataset,
// src/data/worldcities/cities.json. A change to that file moves it.
const MATCHING_ROWS = 1701;

// The tag the application resolves for the locale this run is pinned to in
// playwright.config.ts. The caption groups its count on that tag, so the two
// expectations below are computed through the platform. A separator written by
// hand is the one thing a failure here cannot show.
const RESOLVED_TAG = "en-US";
const GROUPED_MATCHES = new Intl.NumberFormat(RESOLVED_TAG).format(
  MATCHING_ROWS,
);

const RESTORED_CAPTION = `City data with ${GROUPED_MATCHES} entries, currently sorted by Population descending`;

test("a reload restores the whole view from the address", async ({ page }) => {
  await page.goto(RESTORED_ADDRESS);
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  // The settled address has to be the address that was navigated to, so this
  // one assertion catches a serializer that reorders the keys or drops one.
  await expect(page).toHaveURL(RESTORED_ADDRESS);

  await page.reload();
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  // Asserted one at a time, so a regression in any one of the four names itself
  // in the failure.
  await expect(page.getByRole("textbox", { name: "Search" })).toHaveValue(
    "san",
  );
  await expect(page.getByLabel("Per page:")).toHaveValue("25");
  await expect(
    page.getByRole("columnheader", { name: "Population" }),
  ).toHaveAttribute("aria-sort", "descending");
  await expect(page.locator("tbody tr")).toHaveCount(25);
  await expect(page.getByRole("table")).toHaveAccessibleName(RESTORED_CAPTION);

  await expect(page).toHaveURL(RESTORED_ADDRESS);
});

test("a reload keeps a column hidden and the sort on it", async ({ page }) => {
  const address = "/?q=san&sort=-population&hide=population";
  const expectHidden = async () => {
    await expect(page.getByRole("table")).toHaveAccessibleName(
      RESTORED_CAPTION,
      { timeout: DATASET_READY_TIMEOUT_MS },
    );
    await expect(
      page.getByRole("columnheader", { name: "Population", exact: true }),
    ).toHaveCount(0);
    await expect(page).toHaveURL(address);
  };

  await page.goto(address);
  await expectHidden();

  await page.reload();
  await expectHidden();
});

test("a link that names filters opens the filtered table", async ({ page }) => {
  const address = "/?filter.country=Japan&filter.population=min.1000000";
  const expectFiltered = async () => {
    await expect(page.getByRole("table")).toHaveAccessibleName(
      "City data with 14 entries, currently not sorted",
      { timeout: DATASET_READY_TIMEOUT_MS },
    );
    await expect(page).toHaveURL(address);
  };

  await page.goto(address);
  await expectFiltered();

  await page.reload();
  await expectFiltered();
});

test("the keyboard alone hides a column", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  await page.locator("summary", { hasText: "Columns" }).focus();
  await page.keyboard.press("Enter");
  const city = page.getByRole("checkbox", { name: "City" });
  await expect(city).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(city).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("checkbox", { name: "Country", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Space");

  await expect(
    page.getByRole("columnheader", { name: "Country", exact: true }),
  ).toHaveCount(0);
  await expect(page).toHaveURL("/?hide=country");
});

test("the keyboard alone filters by a value", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  await page.locator("summary", { hasText: "Filters" }).focus();
  await page.keyboard.press("Enter");
  const country = page.locator("summary", { hasText: "Filter by Country" });
  await expect(country).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(country).toBeFocused();
  await page.keyboard.press("Enter");
  const find = page.getByRole("searchbox", { name: "Find a value" });
  await expect(find).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(find).toBeFocused();
  await page.keyboard.type("jap");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: "Japan" })).toBeFocused();
  await page.keyboard.press("Space");

  await expect(page).toHaveURL("/?filter.country=Japan");
  await expect(page.getByRole("table")).toHaveAccessibleName(
    "City data with 1,374 entries, currently not sorted",
  );
});

test("a filter on a hidden column is cleared from its button", async ({
  page,
}) => {
  await page.goto("/?hide=country&filter.country=Japan");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  await page.getByRole("button", { name: "Clear Country: Japan" }).click();

  await expect(page).toHaveURL("/?hide=country");
  await expect(page.locator("summary", { hasText: "Filters" })).toBeFocused();
});

test("a typed minimum filters, keeps a partial number and ignores the wheel", async ({
  page,
}) => {
  const address = "/?filter.country=Japan&filter.population=min.1000000";
  await page.goto("/?filter.country=Japan");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  await page.getByText("Filters", { exact: true }).click();
  await page.getByText("Filter by Population").click();
  const minimum = page.getByRole("spinbutton", { name: "Minimum" });

  await minimum.pressSequentially("1000000");

  await expect(page).toHaveURL(address);
  await expect(page.getByRole("table")).toHaveAccessibleName(
    "City data with 14 entries, currently not sorted",
  );

  // A pause past the commit at "1." must not lose the dot.
  await minimum.fill("");
  await minimum.pressSequentially("1.");
  await page.waitForTimeout(400);
  await minimum.pressSequentially("5");
  await expect(page).toHaveURL(
    "/?filter.country=Japan&filter.population=min.1.5",
  );

  // A wheel turn over the focused box scrolls the page and leaves the value.
  await minimum.fill("1000000");
  await expect(page).toHaveURL(address);
  await minimum.hover();
  await page.mouse.wheel(0, 200);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  await expect(minimum).not.toBeFocused();
  await expect(minimum).toHaveValue("1000000");

  // A traversal puts its own minimum into the open panel.
  await page.evaluate(() => {
    window.history.replaceState(null, "", "/?filter.population=min.5000000");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(minimum).toHaveValue("5000000");
});

test("a bound typed just before its panel closes still applies", async ({
  page,
}) => {
  await page.goto("/?filter.country=Japan");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  const summary = page.locator("summary", { hasText: "Filter by Population" });
  const minimum = page.getByRole("spinbutton", { name: "Minimum" });

  await page.getByText("Filters", { exact: true }).click();

  // By mouse, inside the debounce.
  await summary.click();
  await minimum.pressSequentially("1000000");
  await summary.click();
  await expect(page).toHaveURL(
    "/?filter.country=Japan&filter.population=min.1000000",
  );

  // By keyboard.
  await summary.click();
  await minimum.fill("5000000");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    "/?filter.country=Japan&filter.population=min.5000000",
  );
});

test("a press on Clear all wins over a bound typed just before it", async ({
  page,
}) => {
  await page.goto("/?filter.country=Japan&filter.capital=admin");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  const openRange = async () => {
    await page.getByText("Filters", { exact: true }).click();
    await page.getByText("Filter by Population").click();
  };
  await openRange();
  const minimum = page.getByRole("spinbutton", { name: "Minimum" });
  const clearAll = page.getByRole("button", { name: "Clear all filters" });

  await minimum.pressSequentially("5000000");
  // Held past the debounce, as a slow press is.
  await clearAll.hover();
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();

  await expect(page).toHaveURL("/");
  await page.waitForTimeout(400);
  await expect(page).toHaveURL("/");
  // The click also closed the menu.
  await expect(minimum).toHaveCount(0);
  await openRange();
  await expect(minimum).toHaveValue("");
});

test("a page past the end of the results clamps the view and keeps the address", async ({
  page,
}) => {
  const beyondTheEnd = "/?q=san&page=999&size=25";

  await page.goto(beyondTheEnd);
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  // The last page of this term at this size holds the one row the division
  // leaves over.
  await expect(page.locator("tbody tr")).toHaveCount(1);

  // The clamp is a derived read and the stored position is deliberately never
  // written back, so a result set that widens again restores the reader where
  // they were. An address rewritten to the clamped page loses that invariant,
  // and nothing else in the tree notices it across a real load.
  await expect(page).toHaveURL(beyondTheEnd);
});

test("a whitespace-only term is canonicalized away on arrival", async ({
  page,
}) => {
  await page.goto("/?q=%20%20%20&sort=name");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  // The serializer trims the term and omits a value equal to its default, so a
  // term of nothing but spaces names the unsearched view and its key goes. The
  // sort survives untouched. One view has exactly one address, asserted here
  // from the arrival side, which the jsdom suite cannot reach.
  await expect(page).toHaveURL("/?sort=name");

  // A padded link seeds the trimmed term, so the box agrees with the address.
  await expect(page.getByRole("textbox", { name: "Search" })).toHaveValue("");
});

test("a sort key naming no column is dropped on arrival", async ({ page }) => {
  await page.goto("/?q=san&sort=nosuchcolumn&size=25");
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  // The schema rejects and omits an unreadable value, so the two valid
  // parameters survive and the unreadable one is gone. A stale or hostile link
  // is canonicalized on arrival, before it reaches the comparator.
  await expect(page).toHaveURL("/?q=san&size=25");
  await expect(page.getByRole("table")).toHaveAccessibleName(
    `City data with ${GROUPED_MATCHES} entries, currently not sorted`,
  );
});

const FOCUS_PAGE_SIZE = 100;
const LAST_PAGE = Math.ceil(MATCHING_ROWS / FOCUS_PAGE_SIZE);

test("the next control keeps focus when the keyboard reaches the last page", async ({
  page,
}) => {
  await page.goto(`/?q=san&page=${LAST_PAGE - 1}&size=${FOCUS_PAGE_SIZE}`);
  await expect(page.getByRole("table")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  const nextButton = page.getByRole("button", { name: "Go to next page" });
  await nextButton.focus();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(
    `/?q=san&page=${LAST_PAGE}&size=${FOCUS_PAGE_SIZE}`,
  );
  // A natively disabled control used to drop focus to the body here.
  await expect(nextButton).toBeFocused();
  await expect(nextButton).toHaveAttribute("aria-disabled", "true");
});
