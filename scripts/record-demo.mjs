/**
 * Records the README's animated demo from the production build.
 * Run it with `npm run record:demo` after `npm run build`. Needs ffmpeg.
 */

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const root = join(import.meta.dirname, "..");
const OUTPUT = join(root, "docs/assets/demo.webp");
/** The still shown to people who ask for less motion. */
const STILL = join(root, "docs/assets/demo-still.png");
const VIEWPORT = { width: 1000, height: 620 };
/** One step of a movement. ffmpeg times stills in steps of 40 ms. */
const STEP_MS = 40;

if (!existsSync(join(root, "dist/index.html"))) {
  throw new Error("No build in dist/. Run `npm run build` first.");
}

const work = mkdtempSync(join(tmpdir(), "yart-demo-"));
const server = await preview({ root, preview: { port: 0 } });
const browser = await chromium.launch();

try {
  const page = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: 1.5,
    colorScheme: "light",
    locale: "en-US",
    // The build's policy would drop the overlay's inline styles.
    bypassCSP: true,
  });
  const frames = [];
  let pointer = { x: 500, y: 420 };

  /** Shows the page as it is now for a while. */
  async function hold(ms) {
    const path = join(work, `${String(frames.length).padStart(4, "0")}.png`);
    await page.screenshot({ path, animations: "disabled" });
    frames.push({ path, ms });
  }

  /** Runs a movement as eased steps from 0 to 1. */
  async function ease(steps, draw) {
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      await draw(t * t * (3 - 2 * t));
      await hold(STEP_MS);
    }
  }

  async function moveTo(x, y, steps = 12) {
    const from = pointer;
    await ease(steps, async (t) => {
      pointer = { x: from.x + (x - from.x) * t, y: from.y + (y - from.y) * t };
      await page.mouse.move(pointer.x, pointer.y);
      await page.evaluate(
        ([left, top]) => {
          document.getElementById("demo-cursor").style.translate =
            `${left}px ${top}px`;
        },
        [pointer.x, pointer.y],
      );
    });
  }

  async function center(locator) {
    const { x, y, width, height } = await locator.boundingBox();
    return [x + width / 2, y + height / 2];
  }

  /** Moves to an element and clicks it, shrinking the cursor for the press. */
  async function click(locator, modifiers = []) {
    await moveTo(...(await center(locator)));
    const cursor = page.locator("#demo-cursor");
    await cursor.evaluate((el) => (el.style.scale = "0.8"));
    await hold(120);
    for (const key of modifiers) await page.keyboard.down(key);
    await page.mouse.click(pointer.x, pointer.y);
    for (const key of modifiers) await page.keyboard.up(key);
    await cursor.evaluate((el) => (el.style.scale = "1"));
    await page.waitForTimeout(300);
  }

  async function caption(text) {
    await page
      .locator("#demo-caption")
      .evaluate((el, value) => (el.textContent = value), text);
  }

  async function scrollBy(distance, steps) {
    const start = await page.evaluate(() => window.scrollY);
    await ease(steps, (t) =>
      page.evaluate((top) => window.scrollTo(0, top), start + distance * t),
    );
  }

  await page.goto(`${server.resolvedUrls.local[0]}?size=50`);
  await page.getByRole("cell", { name: "Tokyo", exact: true }).waitFor();
  await page.evaluate(({ x, y }) => {
    document.documentElement.insertAdjacentHTML(
      "beforeend",
      `<svg id="demo-cursor" width="26" height="26" viewBox="0 0 24 24" style="position:fixed;left:0;top:0;z-index:99;pointer-events:none;transform-origin:0 0;translate:${x}px ${y}px"><path d="M1 1v18l5-4.6 3.2 7.2 3.4-1.5-3.2-7H16z" fill="#111" stroke="#fff" stroke-width="1.6"/></svg>
      <div id="demo-caption" style="position:fixed;left:50%;bottom:20px;translate:-50% 0;z-index:98;pointer-events:none;padding:10px 20px;border-radius:999px;background:#111827;color:#fff;font:600 18px Arial,sans-serif;white-space:nowrap"></div>`,
    );
  }, pointer);

  const header = (name) =>
    page.locator("thead").getByRole("button", { name, exact: true });

  await caption("50,250 cities, all in the browser");
  await hold(1400);
  copyFileSync(frames[0].path, STILL);

  await caption("Search as you type");
  await click(page.getByRole("textbox", { name: "Search" }));
  for (const letter of "san") {
    await page.keyboard.type(letter);
    await hold(160);
  }
  await page.waitForTimeout(600);
  await hold(1200);

  await caption("Filter any column");
  const filters = page.locator("summary", { hasText: "Filters" });
  await click(filters);
  await hold(320);
  await click(page.locator("summary", { hasText: "Filter by Capital" }));
  await hold(400);
  await click(page.getByRole("checkbox", { name: "admin" }));
  await hold(800);
  await click(filters);
  await hold(600);

  await caption("Click a header to sort");
  await click(header("Country"));
  await hold(1200);

  await caption("Shift+click to sort by more columns");
  await click(header("Population"), ["Shift"]);
  await hold(600);
  await click(header("Population"), ["Shift"]);
  await hold(1400);

  await caption("Drag to resize columns");
  const [edge, middle] = await center(
    page.locator("thead th").nth(1).locator("[aria-hidden=true]").last(),
  );
  await moveTo(edge, middle);
  await page.mouse.down();
  await moveTo(edge + 75, middle, 14);
  await moveTo(edge + 45, middle, 8);
  await page.mouse.up();
  await hold(800);

  await caption("The header stays in view");
  await moveTo(500, 420);
  await scrollBy(900, 30);
  await hold(900);
  await scrollBy(-900, 16);

  await caption("Switch languages");
  const language = page.locator("header select");
  for (const locale of ["es", "fr"]) {
    await click(language);
    // Chromium draws an open select outside the page, so no frame shows it.
    await page.keyboard.press("Escape");
    await language.selectOption(locale);
    await page.waitForTimeout(600);
    await hold(1600);
  }

  const list = join(work, "frames.txt");
  const lines = frames.map(
    ({ path, ms }) => `file '${path}'\nduration ${ms / 1000}`,
  );
  // The last still is named twice, or ffmpeg drops its duration.
  writeFileSync(list, `${lines.join("\n")}\nfile '${frames.at(-1).path}'\n`);
  execFileSync(
    "ffmpeg",
    // prettier-ignore
    [
      "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list,
      "-fps_mode", "vfr", "-c:v", "libwebp_anim", "-quality", "75",
      "-compression_level", "6", "-loop", "0", OUTPUT,
    ],
    { stdio: "inherit" },
  );
  const total = frames.reduce((sum, { ms }) => sum + ms, 0);
  console.log(
    `${OUTPUT}: ${frames.length} frames, ${total / 1000} s, ` +
      `${(statSync(OUTPUT).size / 1e6).toFixed(2)} MB`,
  );
} finally {
  await browser.close();
  await server.close();
  rmSync(work, { recursive: true });
}
