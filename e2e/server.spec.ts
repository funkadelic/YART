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
