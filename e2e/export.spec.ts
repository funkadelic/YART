import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

/** The CSV download, which only a real engine and the built page's CSP can prove. */

// The wait the other end-to-end specs declare for the multi-megabyte dataset.
const DATASET_READY_TIMEOUT_MS = 20_000;

/** Presses the button and reads back what the browser saved. */
async function download(page: Page) {
  const button = page.getByRole("button", { name: "Download CSV" });
  await expect(button).toBeEnabled({ timeout: DATASET_READY_TIMEOUT_MS });
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button.click(),
  ]);
  const text = await readFile(await file.path(), "utf8");
  return { name: file.suggestedFilename(), text };
}

test("saves every filtered city in sorted order, in the shown columns", async ({
  page,
}) => {
  await page.goto(
    "/?filter.country=Japan&sort=-population&hide=capital&hide=countryIso3",
  );
  const caption = page.locator("caption");
  await expect(caption).toContainText("sorted by Population descending", {
    timeout: DATASET_READY_TIMEOUT_MS,
  });
  const table = page.getByRole("table");
  const total = Number(await table.getAttribute("aria-rowcount"));
  expect(total).toBeGreaterThan(11);

  const { name, text } = await download(page);

  expect(name).toBe("cities.csv");
  expect(text.startsWith("\uFEFFCity,Country,Population\r\n")).toBe(true);
  const lines = text.trimEnd().split("\r\n");
  // The header row counts in both.
  expect(lines).toHaveLength(total);
  expect(lines[1]).toMatch(/^Tokyo,Japan,\d+$/);
});

test("saves a film's runtime as a number and its lists in one field", async ({
  page,
}) => {
  await page.goto("/movies.html?q=pulp+fiction");
  await expect(page.locator("tbody tr").first()).toContainText("Pulp Fiction", {
    timeout: DATASET_READY_TIMEOUT_MS,
  });

  const { name, text } = await download(page);

  expect(name).toBe("films.csv");
  expect(text).toMatch(
    /\r\nPulp Fiction,1994,\d+,Quentin Tarantino,action film; action thriller; /,
  );
});
