import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";

import { ServerPage } from "./features/ServerPage/ServerPage";
import {
  describeViolations,
  incompleteRuleIds,
  withoutMenuOverlap,
} from "./test/axeSweep";
import { answeringFetch } from "./test/serverStub";

// The shipped stylesheets, without which the contrast rule reads engine defaults.
import "yet-another-react-table/styles.css";
import "./index.css";

/** No worker here: the fetch below answers in its place. */
vi.mock("./features/ServerPage/mocks/browser", () => ({
  startWorker: () => Promise.resolve(),
}));

/** The rules the engine could not decide, asserted by set equality. */
const EXPECTED_INCOMPLETE: readonly string[] = Object.freeze([]);

/** Every state swept, in order, written by hand so it can disagree with the run. */
const SWEPT_STATES = Object.freeze([
  "light",
  "dark",
  "paged",
  "filtered",
  "chips",
  "empty",
  "busy",
  "error",
  "rtl",
]);

/** The one catalog that ships reading right to left. */
const RTL_CATALOG_ID = "ar-XB";

/** What actually ran, recorded as it runs, so a dropped state goes red. */
const sweptStates: string[] = [];

/** Sized for the film asset to download, parse and sort. */
const DATASET_TIMEOUT = 20_000;

/** Above the table wait, so that wait fails with its own message. */
const WALK_TIMEOUT = 60_000;

/** Waits for the asked page's rows to be on screen. */
const tableSettled = () =>
  waitFor(
    () =>
      expect(
        screen.getByRole("table").parentElement!.getAttribute("aria-busy"),
      ).toBe("false"),
    { timeout: DATASET_TIMEOUT },
  );

/** Waits for the answer to arrive, then holds the document to the rules. */
async function sweep(
  state: string,
  settled: () => Promise<unknown> = tableSettled,
): Promise<void> {
  await settled();
  // A stuck header overlaps a row, which leaves the contrast rule undecided.
  window.scrollTo(0, 0);
  const results = await axe.run(document, {
    resultTypes: ["violations", "incomplete"],
  });

  // Without this, a sweep that decided nothing reads like a clean page.
  expect(results.passes.length, state).toBeGreaterThan(0);
  expect(describeViolations(results), state).toEqual([]);
  expect(incompleteRuleIds(withoutMenuOverlap(results)), state).toEqual(
    EXPECTED_INCOMPLETE,
  );

  sweptStates.push(state);
}

describe("server page accessibility in a real engine", () => {
  // One mount, and every state reached through the control a user would press.
  it(
    "reports no violation in either theme, in any request state or reading right to left",
    { timeout: WALK_TIMEOUT },
    async () => {
      const user = userEvent.setup();
      // Taken before the spy, or the stub would call itself.
      const real = window.fetch.bind(window);
      vi.spyOn(globalThis, "fetch").mockImplementation(answeringFetch(real));

      render(<ServerPage />);

      // Chosen, never inherited from the engine's own preference.
      await user.click(screen.getByRole("radio", { name: "Light" }));
      await screen.findByRole("radio", { name: "Light", checked: true });

      // The whole film list, answered through the mock handlers.
      await screen.findByRole(
        "table",
        { name: /8,945 entries/ },
        { timeout: DATASET_TIMEOUT },
      );
      await sweep("light");

      await user.click(screen.getByRole("radio", { name: "Dark" }));
      await screen.findByRole("radio", { name: "Dark", checked: true });
      await sweep("dark");

      await user.click(screen.getByRole("button", { name: "Go to next page" }));
      await screen.findByText(/^Page 2 of /);
      await sweep("paged");

      // Narrowed to one value, so the list's scroll edge cuts no row off.
      await user.click(screen.getByText("Filters"));
      await user.click(await screen.findByText("Filter by Year"));
      await user.type(
        await screen.findByRole("searchbox", { name: "Find a value" }),
        "1994",
      );
      await user.click(screen.getByRole("checkbox", { name: "1994" }));
      await screen.findByRole("table", { name: /118 entries/ });
      await sweep("filtered");

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
      screen.getByRole("button", { name: "Clear Year: 1994" });
      await sweep("chips");

      await user.type(
        screen.getByRole("textbox", { name: "Search" }),
        "no film is called this",
      );
      const emptied = () =>
        screen.findByText(
          "No films found for that search or filter",
          undefined,
          { timeout: DATASET_TIMEOUT },
        );
      await sweep("empty", emptied);
      await user.clear(screen.getByRole("textbox", { name: "Search" }));
      await screen.findByRole("table", { name: /118 entries/ });
      await tableSettled();

      // Long enough for the sweep to finish while the old rows are dimmed.
      const delay = screen.getByRole("combobox", { name: "Response delay" });
      await user.selectOptions(delay, "3000");
      await user.click(screen.getByRole("button", { name: "Go to next page" }));
      /** Waits until the old rows are drawn dimmed. */
      const dimmed = () =>
        waitFor(() => {
          const box = screen.getByRole("table").parentElement!;
          expect(box.getAttribute("aria-busy")).toBe("true");
          expect(getComputedStyle(box).opacity).toBe("0.6");
        });
      await sweep("busy", dimmed);
      // Still dimmed, so the rules read the busy table and not the answer.
      await dimmed();
      await tableSettled();

      await user.selectOptions(delay, "0");
      await user.click(
        screen.getByRole("button", { name: "Fail the next request" }),
      );
      await user.click(screen.getByRole("button", { name: "Go to next page" }));
      /** Waits for the alert that stands in for the table. */
      const failed = () =>
        screen.findByRole("alert", undefined, { timeout: DATASET_TIMEOUT });
      await sweep("error", failed);
      await user.click(screen.getByRole("button", { name: "Try again" }));
      await screen.findByRole(
        "table",
        { name: /118 entries/ },
        { timeout: DATASET_TIMEOUT },
      );

      // Found by role alone, since its name follows the language it changes.
      await user.selectOptions(
        screen.getByRole("combobox", { name: "Language" }),
        RTL_CATALOG_ID,
      );
      await waitFor(() => {
        expect(document.documentElement.dir).toBe("rtl");
      });
      await sweep("rtl");

      expect(sweptStates).toEqual(SWEPT_STATES);
    },
  );
});
