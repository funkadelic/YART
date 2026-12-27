import { expect, test, type Page } from "@playwright/test";

/**
 * The server page and its mock server in a real browser. jsdom has no service
 * worker, no worker scope and no policy.
 */

// Sized for the worker to start and the film asset to download and parse.
const DATASET_READY_TIMEOUT_MS = 20_000;

/** The table's name before any sort. */
const TABLE_NAME = "Film data with 8,945 entries, currently not sorted";

/** Records every policy violation from the first script on. */
async function watchPolicy(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { violations: seen });
    document.addEventListener("securitypolicyviolation", (event) => {
      seen.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
}

/** Opens the server page and waits for its first page of rows. */
async function openServerPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole("table", { name: TABLE_NAME })).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
}

/** The script of the worker controlling the page, or null without one. */
function controllerScript(page: Page) {
  return page.evaluate(
    () => navigator.serviceWorker.controller?.scriptURL ?? null,
  );
}

test("the server page is answered by its worker, under the shipped policy", async ({
  page,
}) => {
  await watchPolicy(page);
  await openServerPage(page, "/server.html");

  expect(await controllerScript(page)).toMatch(/\/mockServiceWorker\.js$/);

  await page.getByRole("button", { name: "Go to next page" }).click();

  await expect(page.getByText("Page 2 of 895")).toBeVisible();
  // Row 1 is the header, so the second page of ten starts at 12.
  await expect(page.locator("tbody tr").first()).toHaveAttribute(
    "aria-rowindex",
    "12",
  );
  expect(
    await page.evaluate(
      () => (window as unknown as { violations: string[] }).violations,
    ),
  ).toEqual([]);
});

test("the other two pages get no worker while the server page is open", async ({
  context,
  page,
}) => {
  await openServerPage(page, "/server.html");
  const other = await context.newPage();

  for (const path of ["/", "/movies.html"]) {
    await other.goto(path);
    await expect(other.getByRole("table")).toBeVisible({
      timeout: DATASET_READY_TIMEOUT_MS,
    });
    expect.soft(await controllerScript(other), path).toBeNull();
  }
});

test("the server page works without the .html in its address", async ({
  page,
}) => {
  await openServerPage(page, "/server");

  expect(await controllerScript(page)).toMatch(/\/mockServiceWorker\.js$/);
});

/** The caption and body text of a view, once its rows have arrived. */
async function shownRows(page: Page, path: string) {
  await page.goto(path);
  const table = page.getByRole("table");
  await expect(table).toBeVisible({ timeout: DATASET_READY_TIMEOUT_MS });
  await expect(table.locator("..")).toHaveAttribute("aria-busy", "false", {
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  return {
    caption: await table.locator("caption").textContent(),
    rows: await table.locator("tbody").innerText(),
  };
}

// The films page sorts and pages in the client, so it is the mock's oracle.
for (const query of [
  "?q=man&sort=-year&page=2&size=25",
  "?sort=genres&sort=-year&page=3",
]) {
  test(`${query} shows the films page's rows`, async ({ page }) => {
    const films = await shownRows(page, `/movies.html${query}`);
    const server = await shownRows(page, `/server.html${query}`);

    expect(server).toEqual(films);
  });
}

test("a view survives a reload and a Back from another page", async ({
  page,
}) => {
  const path = "/server.html?q=man&sort=-year&page=2&size=25";
  const first = await shownRows(page, path);

  await page.reload();
  await expect(page.getByRole("table").locator("tbody")).toContainText(
    first.rows.split("\t")[0]!,
    { timeout: DATASET_READY_TIMEOUT_MS },
  );
  await expect(page).toHaveURL(path);

  await page.goto("/movies.html");
  await page.goBack();

  await expect(page).toHaveURL(path);
  await expect(page.getByRole("textbox", { name: "Search" })).toHaveValue(
    "man",
  );
  await expect(page.getByRole("table").locator("tbody")).toContainText(
    first.rows.split("\t")[0]!,
    { timeout: DATASET_READY_TIMEOUT_MS },
  );
});

/** A linked year and runtime, on either film page. */
const FILTERED = "?filter.year=1994&filter.runtime=min.120";

/** The film table's name at a count. */
const tableOf = (page: Page, count: string) =>
  page.getByRole("table", { name: new RegExp(`with ${count} entries`) });

test("the server page filters a linked view and lets the chips undo it", async ({
  page,
}) => {
  await page.goto(`/server.html${FILTERED}`);
  await expect(tableOf(page, "27")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  const chips = page.getByRole("button", { name: /^Clear (Year|Runtime):/ });
  await expect(chips).toHaveCount(2);

  await page.getByRole("button", { name: /^Clear Runtime:/ }).click();

  await expect(tableOf(page, "118")).toBeVisible();
  await expect(chips).toHaveCount(1);
  await page.getByText("Filters", { exact: true }).click();
  await page.getByText("Filter by Year").click();
  await expect(page.getByRole("checkbox", { name: "1994" })).toBeChecked();
  // The server sends the years oldest first.
  await expect(
    page
      .getByRole("group", { name: "Filter by Year" })
      .locator("label")
      .first(),
  ).toHaveText("1911");
});

test("the films page drops the same filters", async ({ page }) => {
  await page.goto(`/movies.html${FILTERED}`);

  await expect(tableOf(page, "8,945")).toBeVisible({
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  await expect(page.getByText("Filters", { exact: true })).toHaveCount(0);
});

test("the header row stays in view while a wide server page scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await shownRows(page, "/server.html?size=100");
  const header = page.locator("thead th").first();

  await page
    .locator("tbody tr")
    .nth(50)
    .evaluate((row) => {
      window.scrollBy(0, row.getBoundingClientRect().top - 200);
    });

  expect((await header.boundingBox())!.y).toBeCloseTo(0, 0);
});

test("the first column stays put on a narrow server page", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  await shownRows(page, "/server.html");
  const cell = page.locator("tbody td").first();
  const start = (await cell.boundingBox())!.x;

  const scrolled = await page
    .locator("table")
    .locator("..")
    .evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
      return node.scrollLeft;
    });

  expect(scrolled).toBeGreaterThan(0);
  expect((await cell.boundingBox())!.x).toBeCloseTo(start, 0);
});

test("a request told to fail is retried three times, and Retry works", async ({
  page,
}) => {
  await openServerPage(page, "/server.html");
  const controls = page.getByRole("group", { name: "Mock server" });
  const status = controls.getByRole("status");
  const fail = controls.getByRole("button", { name: "Fail the next request" });

  await fail.click();
  await expect(fail).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Go to next page" }).click();

  await expect(status).toContainText("Retries: 1.");
  // A second passes before the next one, so the failure is still coming.
  await expect(fail).toHaveAttribute("aria-pressed", "true");
  expect(page.url()).not.toContain("fail");
  // Longer than the two waits still to come.
  await expect(status).toContainText("Retries: 3.", { timeout: 10_000 });
  await expect(page.getByRole("alert")).toContainText(
    "The film data could not be downloaded (status 503).",
  );
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  // Drawn although every press here is a mouse click.
  await expect(retry).toHaveCSS("outline-style", "solid");
  await expect(page.getByText("Columns", { exact: true })).toBeVisible();

  await retry.click();

  await expect(page.getByText("Page 2 of 895")).toBeVisible();
  await expect(fail).toHaveAttribute("aria-pressed", "false");
});

/** Opens the page with a server that takes three seconds from here on. */
async function openSlowServerPage(page: Page) {
  await openServerPage(page, "/server.html");
  await page
    .getByRole("combobox", { name: "Response delay" })
    .selectOption("3000");
}

test("a slow page is named at once, over the old rows", async ({ page }) => {
  await openSlowServerPage(page);
  const table = page.getByRole("table");
  const first = page.locator("tbody tr").first();
  const film = await first.innerText();

  await page.getByRole("button", { name: "Go to next page" }).click();

  // Each well inside the three seconds the rows take.
  await expect(page).toHaveURL(/page=2/, { timeout: 1_000 });
  await expect(page.getByText("Page 2 of 895")).toBeVisible({
    timeout: 1_000,
  });
  await expect(table.locator("..")).toHaveAttribute("aria-busy", "true", {
    timeout: 1_000,
  });
  expect(await first.innerText()).toBe(film);
  expect(page.url()).not.toContain("delay");

  await expect(table.locator("..")).toHaveAttribute("aria-busy", "false", {
    timeout: 10_000,
  });
  await expect(first).toHaveAttribute("aria-rowindex", "12");
  expect(await first.innerText()).not.toBe(film);
});

test("a page asked past is canceled and never shown", async ({ page }) => {
  /** The first film's title on a page of the unsorted view. */
  const titleOn = async (number: number) => {
    await shownRows(page, `/server.html?page=${number}`);
    return (await page.locator("tbody td").first().textContent())!;
  };
  const second = await titleOn(2);
  const third = await titleOn(3);
  await openSlowServerPage(page);
  // Every first title the table ever holds from here on.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      seen.push(document.querySelector("tbody td")?.textContent ?? "");
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  const next = page.getByRole("button", { name: "Go to next page" });

  await next.click();
  await next.click();

  await expect(page.getByRole("group", { name: "Mock server" })).toContainText(
    "Canceled requests: 1.",
  );
  await expect(page.locator("tbody td").first()).toHaveText(third, {
    timeout: 10_000,
  });
  const seen = await page.evaluate(
    () => (window as unknown as { seen: string[] }).seen,
  );
  expect(seen).toContain(third);
  expect(seen).not.toContain(second);
});

test("the header reaches the server page and leads on from it", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Datasets" });

  await nav.getByRole("link", { name: "Server mode" }).click();

  await expect(page).toHaveURL("/server.html");
  await expect(nav.getByRole("link", { name: "Server mode" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("heading", { name: "Server Mode" }),
  ).toBeVisible();

  await nav.getByRole("link", { name: "Films" }).click();

  await expect(page).toHaveURL("/movies.html");
});

test("a mock server that failed to start starts on a retry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Fails in the first document only.
    if (sessionStorage.getItem("failed")) return;
    sessionStorage.setItem("failed", "1");
    navigator.serviceWorker.register = () =>
      Promise.reject(new TypeError("The script did not load"));
  });
  await page.goto("/server.html?sort=title&page=2");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();

  await retry.click();

  await expect(
    page.getByRole("table", { name: /8,945 entries/ }),
  ).toBeVisible();
  await expect(page.getByText("Page 2 of 895")).toBeVisible();
  await expect(page).toHaveURL("/server.html?sort=title&page=2");
});

test("a first visit loads the page once", async ({ page }) => {
  await page.goto("/server.html");
  await expect(
    page.getByRole("table", { name: /8,945 entries/ }),
  ).toBeVisible();

  const visits = await page.evaluate(() =>
    (
      performance.getEntriesByType(
        "navigation",
      ) as PerformanceNavigationTiming[]
    ).map(({ type }) => type),
  );

  expect(visits).toEqual(["navigate"]);
});
