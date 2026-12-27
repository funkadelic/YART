import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { page } from "vitest/browser";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";

import { CITY_PAGE } from "./features/cities/cityPage";
import { DatasetPage } from "./features/DatasetPage";
import { describeViolations, incompleteRuleIds } from "./test/axeSweep";
import { required } from "./test/required";

// The shipped stylesheets, which only the entry module pulls in. Every design
// token lives in them, so a sweep that skipped it would run the contrast rule over
// the engine's default black on white and report on a page no reader ever sees.
import "yet-another-react-table/styles.css";
import "./index.css";

// The rules the engine could not decide, asserted by set equality. Empty,
// because a real engine has a layout engine and a canvas, so it can sample the
// rendered color pair behind an element and the contrast rule and the page-level
// rules run. An undecided rule fails the run.
const EXPECTED_INCOMPLETE: readonly string[] = Object.freeze([]);

/**
 * Every state the app is swept in, in the order the sweeps run. Written out by
 * hand, so it can disagree with what actually ran.
 */
const SWEPT_STATES = Object.freeze([
  "loading",
  "error",
  "light",
  "dark",
  "columns",
  "widths",
  "filters",
  "chips",
  "sorted",
  "sorts",
  "paged",
  "empty",
  "rtl",
  "rtl menu",
  "narrow",
]);

/**
 * The one catalog that ships reading right to left. It is a pseudo-locale and
 * not a language, and it ships because the other three all read left to right,
 * which would leave the direction half of this file with nothing to assert
 * against.
 */
const RTL_CATALOG_ID = "ar-XB";

/**
 * The inset the search icon sits at, and the inset the input reserves for it.
 * One token, var(--yart-space-4), restated here as a resolved length, per the
 * convention that a value the subject also defines is written out in the test so
 * the assertion cannot pass for whatever the subject holds.
 */
const SEARCH_ICON_INSET = "16px";

/**
 * The wide inset the input reserves for that icon, var(--yart-space-11), and the
 * narrow one on its other side, var(--yart-space-2-5). Written out for the same
 * reason the inset above is.
 */
const SEARCH_RESERVED_INSET = "44px";
const SEARCH_PLAIN_INSET = "10px";

/** A mirrored glyph, as the engine resolves scaleX(-1). */
const MIRRORED = "matrix(-1, 0, 0, 1, 0, 0)";

/**
 * Narrow enough for the table's horizontal scroll container, which only exists
 * below 768px, and the desktop size the browser project is configured with and
 * which the closing sweep state assumes. Written out here, because restoring to
 * whatever the runner happens to report would make the restoration
 * unfalsifiable.
 */
const NARROW_VIEWPORT = Object.freeze({ width: 480, height: 900 });
const DESKTOP_VIEWPORT = Object.freeze({ width: 1280, height: 900 });

/** Above the 20 s table wait, so that wait fails with its own message. */
const WALK_TIMEOUT = 60_000;

/**
 * What actually ran, recorded as it runs. A state quietly dropped from the walk
 * below leaves this short of the list above and the closing assertion goes red.
 */
const sweptStates: string[] = [];

/**
 * Runs the rule engine over whatever is currently on screen and holds both
 * assertions, so a state added to the walk cannot arrive with only half of
 * them. The state name rides along as the assertion message, so a failure says
 * which of the swept states broke.
 *
 * The context is the document: nine rules match the html element, and a body
 * context reports them neither as violations nor as undecided. Here the page
 * is the real page, so the page-level rules read what a reader would load.
 *
 * resultTypes is passed because without it the engine builds a full node list
 * for the thirty-odd rules that pass on every sweep, and nothing reads it. It
 * still reports which rules passed, and the first assertion below reads that.
 */
async function sweep(
  state: string,
  skippedRules: readonly string[] = [],
): Promise<void> {
  const results = await axe.run(document, {
    resultTypes: ["violations", "incomplete"],
    rules: Object.fromEntries(
      skippedRules.map((rule) => [rule, { enabled: false }]),
    ),
  });

  // Both assertions below compare against an empty set in this file, so a sweep
  // that reached a verdict on nothing reads exactly like a sweep of a clean
  // page. The rules that passed tell the two apart. Asserted as a floor rather
  // than as the count evaluated today, so a rule retired upstream is not a
  // failure and an engine that ran nothing still is.
  expect(results.passes.length, state).toBeGreaterThan(0);

  expect(describeViolations(results), state).toEqual([]);
  const undecided = results.incomplete.filter(
    ({ id, nodes }) =>
      id !== "color-contrast" ||
      !nodes.every(({ target }) => isUnderMenu(target.join(" "))),
  );
  expect(
    incompleteRuleIds({ ...results, incomplete: undecided }),
    state,
  ).toEqual(EXPECTED_INCOMPLETE);

  // Recorded after the assertions, so a state that failed its sweep never counts
  // as swept clean.
  sweptStates.push(state);
}

/**
 * Whether the open menu's panel lies over part of a node outside it, which
 * leaves the contrast rule no background to sample there. The states with no
 * menu open decide those nodes.
 */
function isUnderMenu(selector: string): boolean {
  const panel = document.querySelector("details[open] > div");
  const node = document.querySelector(selector);
  if (!panel || !node || panel.contains(node)) return false;
  const over = panel.getBoundingClientRect();
  const box = node.getBoundingClientRect();
  return (
    box.left < over.right &&
    box.right > over.left &&
    box.top < over.bottom &&
    box.bottom > over.top
  );
}

/**
 * Waits for the table to stop re-sorting and for the fade back to full opacity to
 * finish. The contrast rule reads the interpolated opacity, so a sweep that starts
 * mid-fade measures a dimmed table.
 */
async function settled(): Promise<void> {
  const container = required(
    screen.getByRole("table").parentElement ?? undefined,
    "the table's scroll container",
  );

  await waitFor(() => {
    expect(container.getAttribute("aria-busy")).toBe("false");
  });
  await Promise.all(container.getAnimations().map((a) => a.finished));
}

describe("accessibility in a real engine", () => {
  // Fifteen states off one mount. Every transition goes through the control a
  // reader would press, so a control that has stopped working fails the sweep
  // instead of the sweep quietly visiting a state no reader can reach.
  it(
    "reports no violation while loading, after a failed load, in either theme, with each menu open, with a filter on, sorted, paged, emptied, reading right to left, or on a narrow screen",
    { timeout: WALK_TIMEOUT },
    async () => {
      const user = userEvent.setup();

      // The first request is held and then failed, so the loading and error views
      // are on screen long enough to sweep. The once-implementation is spent by
      // that call, so the retry below reaches the real asset.
      let releaseRequest = () => {};

      vi.spyOn(globalThis, "fetch").mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            releaseRequest = () => {
              resolve(new Response("not found", { status: 404 }));
            };
          }),
      );

      render(<DatasetPage config={CITY_PAGE} />);

      // The first state is chosen explicitly. Left on the default, the theme
      // resolves against the engine's own preference, which would sweep the
      // dark palette twice on a machine that prefers dark and never sweep light.
      await user.click(screen.getByRole("radio", { name: "Light" }));
      await screen.findByRole("radio", { name: "Light", checked: true });

      screen.getByText("Downloading the city data...");
      await sweep("loading");

      releaseRequest();
      await screen.findByText(
        "Error: The city data could not be downloaded (status 404).",
      );
      await sweep("error");

      await user.click(screen.getByRole("button", { name: "Try again" }));

      // The file's only long wait, because the retry fetches the real
      // multi-megabyte dataset asset across the dev server, parses and
      // indexes it.
      await screen.findByRole("table", {}, { timeout: 20_000 });
      await sweep("light");

      await user.click(screen.getByRole("radio", { name: "Dark" }));
      await screen.findByRole("radio", { name: "Dark", checked: true });
      await sweep("dark");

      await user.click(screen.getByText("Columns"));
      await user.click(screen.getByRole("checkbox", { name: "Country" }));
      expect(
        screen.queryByRole("columnheader", { name: "Country" }),
      ).not.toBeInTheDocument();
      await sweep("columns");
      await user.click(screen.getByRole("checkbox", { name: "Country" }));
      screen.getByRole("columnheader", { name: "Country" });

      const citySlider = await screen.findByRole("slider", {
        name: "Width of City",
      });
      const cityHeader = screen.getByRole("columnheader", { name: "City" });
      const widthBefore = cityHeader.getBoundingClientRect().width;
      // user-event does not move a range input.
      fireEvent.change(citySlider, { target: { value: "30" } });
      expect(cityHeader.getBoundingClientRect().width).toBeGreaterThan(
        widthBefore,
      );
      await settled();
      await sweep("widths");
      // Reset, so the later states start even and storage holds no number.
      await user.click(
        screen.getByRole("button", { name: "Reset column widths" }),
      );
      await user.click(screen.getByText("Columns"));

      // Narrowed to one value, so the list's own scroll edge cuts no row off
      // and contrast is decided for every pair.
      await user.click(screen.getByText("Filters"));
      await user.click(await screen.findByText("Filter by Country"));
      await user.type(
        await screen.findByRole("searchbox", { name: "Find a value" }),
        "jap",
      );
      await user.click(screen.getByRole("checkbox", { name: "Japan" }));
      await user.click(screen.getByText("Filter by Population"));
      await screen.findByRole("spinbutton", { name: "Minimum" });
      await settled();
      await sweep("filters");
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
      await sweep("chips");
      await user.click(
        screen.getByRole("button", { name: "Clear Country: Japan" }),
      );

      // The cold sort of the whole dataset runs across frames behind aria-busy,
      // so the sweep waits for the settled order and not the one being replaced.
      await user.click(screen.getByRole("button", { name: "City" }));
      await waitFor(() => {
        expect(
          screen
            .getByRole("columnheader", { name: /^City/ })
            .getAttribute("aria-sort"),
        ).toBe("ascending");
      });
      await settled();
      await sweep("sorted");

      await user.click(screen.getByText("Sort"));
      await user.selectOptions(
        await screen.findByRole("combobox", { name: "Sort column 2" }),
        "country",
      );
      screen.getByRole("combobox", { name: "Sort column 3" });
      await settled();
      expect(
        screen.getByRole("columnheader", { name: "Country" }),
      ).not.toHaveAttribute("aria-sort");
      await sweep("sorts");

      await user.click(screen.getByRole("button", { name: "Go to next page" }));
      await screen.findByText(/^Page 2 of /);
      await sweep("paged");

      // The box is cleared afterwards so the layout checks below have rows to read.
      const searchBox = screen.getByRole("textbox", { name: "Search" });

      await user.type(searchBox, "no city is called this");
      await screen.findByText("No cities found");
      await sweep("empty");

      await user.clear(searchBox);
      // Past the debounce, the restored rows still take the City sort, which ran
      // past 600 ms on hosted runners.
      await screen.findByRole("table", {}, { timeout: 20_000 });

      // Operating the picker, so the state swept is one a reader can actually
      // reach. Found by role alone, because its own accessible name follows the
      // language it is about to change.
      await user.selectOptions(
        screen.getByRole("combobox", { name: "Language" }),
        RTL_CATALOG_ID,
      );
      await waitFor(() => {
        expect(document.documentElement.dir).toBe("rtl");
      });
      await settled();
      await sweep("rtl");

      // Open for this sweep and the narrow one, which cover a layout's own
      // sliders. Matched loosely, since the name is now the pseudo-locale's.
      await user.click(screen.getByText(/Columns/));
      expect((await screen.findAllByRole("slider"))[0]).toHaveAttribute(
        "aria-valuetext",
        expect.stringContaining("percent"),
      );
      // Contrast is skipped: the pseudo-locale's isolates split each line into
      // boxes over different cells, which the engine cannot decide. The widths
      // state decides the same color pairs.
      await sweep("rtl menu", ["color-contrast"]);

      // Two of the six rewritten declarations, read back as the engine resolved
      // them. Only a layout engine resolves a logical property and a direction to
      // a physical side. Reverting either declaration turns this red.
      const searchIcon = required(
        screen.getByRole("textbox").previousElementSibling ?? undefined,
        "the search icon beside the search box",
      );

      // Under this direction the reading start is the right-hand side, so the
      // inline-start inset resolves onto the right edge, and so does the wide half
      // of the padding that reserves room for the icon. The two were rewritten as
      // a pair and are asserted as one, because either alone leaves the icon
      // sitting over the text.
      expect(getComputedStyle(searchIcon).right).toBe(SEARCH_ICON_INSET);

      const searchPadding = getComputedStyle(screen.getByRole("textbox"));

      expect(searchPadding.paddingRight).toBe(SEARCH_RESERVED_INSET);
      expect(searchPadding.paddingLeft).toBe(SEARCH_PLAIN_INSET);

      // The number column, the last of the five. Its cells carry the alignment
      // and its neighbors do not, so a class on the wrong cell fails here.
      const bodyCells = within(
        required(screen.getAllByRole("row")[1], "the first data row"),
      ).getAllByRole("cell");

      expect(
        getComputedStyle(required(bodyCells[4], "the population cell"))
          .textAlign,
      ).toBe("end");
      expect(
        getComputedStyle(required(bodyCells[0], "the first column's cell"))
          .textAlign,
      ).toBe("start");

      // The header control shrinks to its content, so only the auto margin
      // carries it to that edge. Under this direction it resolves onto the right.
      const sortControl = getComputedStyle(
        within(
          required(
            screen.getAllByRole("columnheader")[4],
            "the population header cell",
          ),
        ).getByRole("button"),
      );

      expect(sortControl.marginLeft).toBe("0px");
      expect(Number.parseFloat(sortControl.marginRight)).toBeGreaterThan(0);

      // The remaining two of the six, on the header's segmented control. Its
      // automatic margin resolves onto the reading-end side, so the control still
      // pins to the trailing edge. The reset on the reading-start-most label keeps
      // the separator hairlines between the labels instead of doubling one against
      // the outer edge.
      const themeControl = screen.getByRole("radiogroup");
      const themeMargins = getComputedStyle(themeControl);

      expect(themeMargins.marginLeft).toBe("0px");
      expect(Number.parseFloat(themeMargins.marginRight)).toBeGreaterThan(0);

      const themeLabels = within(themeControl)
        .getAllByRole("radio")
        .map((input, index) =>
          required(
            input.nextElementSibling ?? undefined,
            `the label beside theme option ${String(index)}`,
          ),
        );

      expect(themeLabels).toHaveLength(3);

      themeLabels.forEach((label, index) => {
        const hairlines = getComputedStyle(label);

        expect(hairlines.borderLeftWidth, String(index)).toBe("0px");
        expect(hairlines.borderRightWidth, String(index)).toBe(
          index === 0 ? "0px" : "1px",
        );
      });

      // The four page controls read first, previous, next, last from the reading
      // start, which under this direction runs right to left across the row. Their
      // document order is that order, so their resolved left edges must descend.
      // Named, because the header holds a second navigation landmark. Matched
      // loosely, because this run reads the pseudo-locale.
      const controls = within(
        screen.getByRole("navigation", { name: /pagination/ }),
      ).getAllByRole("button");

      expect(controls).toHaveLength(4);

      const edges = controls.map(
        (control) => control.getBoundingClientRect().left,
      );

      expect(edges).toEqual([...edges].toSorted((a, b) => b - a));

      // Flex reverses position only. The glyphs are mirrored by the stylesheet,
      // and without that rule they would silently point the wrong way.
      for (const control of controls) {
        const glyph = required(
          control.querySelector("svg") ?? undefined,
          "the page control's glyph",
        );

        expect(getComputedStyle(glyph).transform).toBe(MIRRORED);
      }

      // The scroll container only exists below 768px, and the project runs at a
      // desktop size on purpose, so the viewport is narrowed for this one check
      // and put back before the assertion that closes the file.
      await page.viewport(NARROW_VIEWPORT.width, NARROW_VIEWPORT.height);

      const scroller = required(
        screen.getByRole("table").parentElement ?? undefined,
        "the table's scroll container",
      );

      await waitFor(() => {
        expect(getComputedStyle(scroller).overflowX).toBe("auto");
      });

      expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);

      // Overflowing, the scroller is a named tab stop, and the rule engine
      // checks it as the landmark it now is.
      const region = await screen.findByRole("region", {
        name: required(
          screen.getByRole("table").querySelector("caption")?.textContent ??
            undefined,
          "the table's caption",
        ),
      });
      expect(region).toBe(scroller);
      expect(region).toHaveAttribute("tabindex", "0");
      await waitFor(() => {
        expect(screen.getAllByRole("slider")[0]).toHaveAttribute(
          "aria-valuetext",
          expect.stringContaining("pixels"),
        );
      });
      // Contrast is skipped here: cells cut by the scroller's edge leave the
      // engine no background to sample, and the desktop sweeps decide the same
      // color pairs.
      await sweep("narrow", ["color-contrast"]);

      // This asserts reachability, because under this direction the scroll offset
      // runs negative in a standards-compliant engine, nothing in this tree reads
      // one, and a test that started would be the first. The first column reads at
      // the start edge and is on screen; the last is the one the container exists
      // to reach, so it lies off the visible box while still being laid out.
      const narrowCells = within(
        required(screen.getAllByRole("row")[1], "the first data row"),
      ).getAllByRole("cell");
      const scrollerBox = scroller.getBoundingClientRect();
      const firstBox = required(
        narrowCells[0],
        "the first column's cell",
      ).getBoundingClientRect();
      const lastBox = required(
        narrowCells.at(-1),
        "the last column's cell",
      ).getBoundingClientRect();

      for (const box of [firstBox, lastBox]) {
        expect(box.width).toBeGreaterThan(0);
        expect(box.height).toBeGreaterThan(0);
      }

      expect(firstBox.right).toBeLessThanOrEqual(Math.ceil(scrollerBox.right));
      expect(lastBox.left).toBeLessThan(scrollerBox.left);

      await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);

      // Back at desktop width nothing scrolls, so the tab stop is gone.
      await waitFor(() => {
        expect(scroller).not.toHaveAttribute("tabindex");
      });
      expect(screen.queryByRole("region")).not.toBeInTheDocument();

      expect(sweptStates).toEqual(SWEPT_STATES);
    },
  );
});
