import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { en } from "../../i18n/catalogs/en";
import { es } from "../../i18n/catalogs/es";
import { fr } from "../../i18n/catalogs/fr";
import { FILM_FIXTURE } from "../../test/filmFixture";
import { layOutHeader } from "../../test/headerCells";

/** Stands in for the mock server's start, which jsdom cannot run. */
const startWorker = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("./mocks/browser", () => ({ startWorker }));

/** A request the page made, answered by hand. */
interface Sent {
  readonly query: URLSearchParams;
  readonly signal: AbortSignal | null | undefined;
  readonly resolve: (response: Response) => void;
  readonly reject: (cause: unknown) => void;
}

/** Every request since the test began, oldest first. */
let sent: Sent[] = [];

beforeEach(() => {
  // A fresh module graph, so no test inherits another's started worker.
  vi.resetModules();
  startWorker.mockReset().mockResolvedValue();
  sent = [];
  // Ignores the signal on purpose, so a late answer can still arrive.
  vi.spyOn(globalThis, "fetch").mockImplementation(
    (input, init) =>
      new Promise((resolve, reject) => {
        sent.push({
          query: new URL(input as string, window.location.href).searchParams,
          signal: init?.signal,
          resolve,
          reject,
        });
      }),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

/** Ten films whose titles say which page they belong to. */
function pageOf(page: number, years = ["1957", "1974", "1994"]) {
  const rows = FILM_FIXTURE.slice(0, 10).map((film, at) => ({
    ...film,
    title: `Page ${page} film ${at + 1}`,
  }));
  const filterValues = [{ columnId: "year", values: years }];
  return Response.json({
    rows,
    rowCount: 35,
    page,
    pageSize: 10,
    filterValues,
  });
}

/** Lets one request's outcome run all the way to the screen. */
async function settle(outcome: () => void) {
  await act(async () => {
    outcome();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The request at a position, once the page has made it. */
async function request(at: number) {
  await waitFor(() => expect(sent.length).toBeGreaterThan(at));
  return sent[at]!;
}

/** Answers the request at a position with a page. */
async function answer(at: number, page: number, years?: string[]) {
  const { resolve } = await request(at);
  await settle(() => resolve(pageOf(page, years)));
}

/** Mounts the page, telling the caller about every commit. */
async function mount(onRender: () => void = () => {}, { strict = false } = {}) {
  const { ServerPage } = await import("./ServerPage");
  const page = (
    <Profiler id="page" onRender={onRender}>
      <ServerPage />
    </Profiler>
  );
  render(strict ? <StrictMode>{page}</StrictMode> : page);
}

/** Runs a faked clock on, with everything it wakes. */
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Ends the request at a position and each retry that follows, on a faked clock. */
async function failForGood(
  at: number,
  arrive: (attempt: Sent) => void = (attempt) =>
    attempt.resolve(new Response(null, { status: 503 })),
  retries = 3,
) {
  await request(at);
  vi.useFakeTimers();
  for (const [retry, wait] of [500, 1_000, 2_000].slice(0, retries).entries()) {
    arrive(sent[at + retry]!);
    await advance(wait);
  }
  arrive(sent[at + retries]!);
  await advance(0);
  vi.useRealTimers();
}

/** The element the table marks busy. */
const busy = () =>
  screen.getByRole("table").parentElement!.getAttribute("aria-busy");

/** The first body row's place in the whole collection. */
const firstRowIndex = () =>
  document.querySelector("tbody tr")!.getAttribute("aria-rowindex");

/** The pager button of that name. */
const button = (name: string) => screen.getByRole("button", { name });

/** The button for the page after. */
const next = () => button(en.common.nextPage);

/** The header button that sorts by title. */
const titleSort = () =>
  within(
    screen.getByRole("columnheader", { name: en.films.columns.title }),
  ).getByRole("button");

describe("ServerPage requests", () => {
  it("keeps the old rows, busy, until the asked page arrives", async () => {
    const user = userEvent.setup({ delay: null });
    const busyOnPageTwo: (string | null)[] = [];
    await mount(() => {
      if (screen.queryByText("Page 2 of 4")) busyOnPageTwo.push(busy());
    });
    await answer(0, 1);

    await user.click(next());

    expect(screen.getByText("Page 2 of 4")).toBeInTheDocument();
    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(firstRowIndex()).toBe("2");
    // The new number and the busy mark arrive in one commit.
    expect(busyOnPageTwo[0]).toBe("true");
    expect(busyOnPageTwo).not.toContain("false");

    await answer(1, 2);

    expect(screen.getByText("Page 2 film 1")).toBeInTheDocument();
    expect(firstRowIndex()).toBe("12");
    expect(busy()).toBe("false");
    expect(sent).toHaveLength(2);
  });

  it("reads as busy in the same commit that shows a new sort", async () => {
    const user = userEvent.setup({ delay: null });
    const busyWhenSorted: (string | null)[] = [];
    await mount(() => {
      const header = screen.queryByRole("columnheader", {
        name: en.films.columns.title,
      });
      if (header?.hasAttribute("aria-sort")) busyWhenSorted.push(busy());
    });
    await answer(0, 1);

    await user.click(titleSort());

    // A later commit would let the table report the sort settled over the
    // old rows.
    expect(busyWhenSorted[0]).toBe("true");
    expect(busyWhenSorted).not.toContain("false");
  });

  it.each([
    ["answer", (late: Sent) => late.resolve(pageOf(2))],
    ["failure", (late: Sent) => late.reject(new TypeError("dropped"))],
  ])("drops a late %s to a page no longer wanted", async (_, arrive) => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(next());
    const stale = await request(1);

    await user.click(next());
    await request(2);

    expect(stale.signal?.aborted).toBe(true);
    await settle(() => arrive(stale));
    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(busy()).toBe("true");

    await answer(2, 3);

    expect(screen.getByText("Page 3 film 1")).toBeInTheDocument();
    expect(sent).toHaveLength(3);
  });

  it("asks for nothing on the way back to the page on screen", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(next());
    const stale = await request(1);

    await user.click(button(en.common.previousPage));

    expect(stale.signal?.aborted).toBe(true);
    expect(busy()).toBe("false");
    expect(sent).toHaveLength(2);
  });

  it("makes one request each for a sort, a page, a language and a size", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);

    await user.click(titleSort());
    await answer(1, 1);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.query.getAll("sort")).toEqual(["title"]);

    await user.click(next());
    await answer(2, 2);
    expect(sent).toHaveLength(3);
    expect(sent[2]!.query.get("page")).toBe("2");

    await user.selectOptions(
      screen.getByRole("combobox", { name: en.common.languageName }),
      "es",
    );
    await answer(3, 2);
    expect(sent).toHaveLength(4);
    expect(sent.map(({ query }) => query.get("locale"))).toEqual([
      "en-US",
      "en-US",
      "en-US",
      "es-ES",
    ]);

    await user.selectOptions(
      screen.getByRole("combobox", { name: es.common.pageSize }),
      "25",
    );
    await answer(4, 1);
    expect(sent).toHaveLength(5);
    expect(sent[4]!.query.get("size")).toBe("25");
  });

  it("never sends a request replaced while the server was starting", async () => {
    const user = userEvent.setup({ delay: null });
    let started = () => {};
    startWorker.mockReturnValue(
      new Promise((resolve) => {
        started = resolve;
      }),
    );
    await mount();
    await waitFor(() => expect(startWorker).toHaveBeenCalled());

    await user.selectOptions(
      screen.getByRole("combobox", { name: en.common.languageName }),
      "es",
    );
    await settle(started);

    expect(sent.map(({ query }) => query.get("locale"))).toEqual(["es-ES"]);
  });
});

/** The search box. */
const searchBox = () =>
  screen.getByRole("textbox", { name: en.common.searchName });

describe("ServerPage address", () => {
  it("names a sort and a page before their rows arrive", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);

    await user.click(titleSort());

    expect(window.location.search).toBe("?sort=title");
    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();

    await user.click(next());

    expect(window.location.search).toBe("?sort=title&page=2");
    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(busy()).toBe("true");
  });

  it("asks for the view a link names, its term in the box", async () => {
    window.history.replaceState(null, "", "?q=man&sort=-year&page=2&size=25");
    await mount();

    const { query } = await request(0);

    expect(Object.fromEntries(query)).toEqual({
      q: "man",
      sort: "-year",
      page: "2",
      size: "25",
      locale: "en-US",
      delay: "400",
    });
    expect(searchBox()).toHaveValue("man");
  });

  it("restores the view Back returns to", async () => {
    await mount();
    await answer(0, 1);

    window.history.replaceState(null, "", "?q=man&sort=title");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    const { query } = await request(1);
    expect(query.get("q")).toBe("man");
    expect(query.getAll("sort")).toEqual(["title"]);
    expect(searchBox()).toHaveValue("man");
  });

  it("asks once after a pause in typing, for the first page", async () => {
    window.history.replaceState(null, "", "?page=2");
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 2);

    await user.type(searchBox(), "man");
    const { query } = await request(1);

    expect(query.get("q")).toBe("man");
    expect(query.get("page")).toBeNull();
    expect(window.location.search).toBe("?q=man");
    expect(sent).toHaveLength(2);
  });
});

/** Opens the Filters menu and its year section. */
async function openYears(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText(en.common.filterPanel));
  await user.click(
    await screen.findByText(en.common.filterControl(en.films.columns.year)),
  );
}

/** The checkbox of one year in the open section. */
const yearBox = (year: string) => screen.getByRole("checkbox", { name: year });

describe("ServerPage filters", () => {
  it("asks once for a checked year, from the first page", async () => {
    window.history.replaceState(null, "", "?page=2");
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 2);
    await openYears(user);

    await user.click(yearBox("1974"));

    expect(window.location.search).toBe("?filter.year=1974");
    const { query } = await request(1);
    expect(query.getAll("filter.year")).toEqual(["1974"]);
    expect(query.get("page")).toBeNull();
    expect(sent).toHaveLength(2);
  });

  it("keeps the open year section and its boxes when a new list arrives", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await openYears(user);
    await user.click(yearBox("1974"));
    const box = yearBox("1974");

    // Still there while the page loads.
    expect(yearBox("1957")).toBeInTheDocument();
    await answer(1, 1, ["1974", "1999"]);

    expect(yearBox("1974")).toBe(box);
    expect(box).toBeChecked();
    expect(yearBox("1999")).not.toBeChecked();
  });

  it("offers a linked year's chip and section with the first answer", async () => {
    window.history.replaceState(null, "", "?filter.year=1974");
    const user = userEvent.setup({ delay: null });
    await mount();
    await request(0);
    const chip = () =>
      screen.queryByRole("button", {
        name: en.common.clearValues("en-US", en.films.columns.year, ["1974"]),
      });

    expect(screen.queryByText(en.common.filterPanel)).not.toBeInTheDocument();
    expect(chip()).not.toBeInTheDocument();

    await answer(0, 1);
    await openYears(user);
    expect(yearBox("1974")).toBeChecked();

    await user.click(chip()!);

    const { query } = await request(1);
    expect(query.has("filter.year")).toBe(false);
    expect(window.location.search).toBe("");
    expect(sent).toHaveLength(2);
  });
});

describe("ServerPage columns", () => {
  it("hides a column without asking the server again", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);

    await user.click(screen.getByText(en.common.columnVisibility));
    await user.click(
      await screen.findByRole("checkbox", { name: en.films.columns.year }),
    );

    expect(
      screen.queryByRole("columnheader", { name: en.films.columns.year }),
    ).not.toBeInTheDocument();
    expect(window.location.search).toBe("?hide=year");
    expect(sent).toHaveLength(1);
  });

  it("saves widths under its own key, asking for nothing", async () => {
    const films = JSON.stringify({ wide: [], narrow: [] });
    localStorage.setItem("yart-column-widths-films", films);
    // The sliders need a measured table.
    layOutHeader([200, 200, 200, 200, 200, 200]);
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);

    await user.click(screen.getByText(en.common.columnVisibility));
    fireEvent.change(
      await screen.findByRole("slider", {
        name: en.common.columnWidth(en.films.columns.title),
      }),
      { target: { value: "40" } },
    );

    expect(localStorage.getItem("yart-column-widths-server")).toContain(
      "title",
    );
    expect(localStorage.getItem("yart-column-widths-films")).toBe(films);
    expect(sent).toHaveLength(1);
  });
});

/** The button that makes the next request fail. */
const failButton = () => button(en.server.failNext);

/** The announced retries, then the canceled requests, which are only shown. */
const counts = () => {
  const announced = screen.getByRole("status");
  return [announced.textContent, announced.nextElementSibling!.textContent];
};

/** What the two read at two counts. */
const counted = (retries: number, canceled: number) => [
  en.server.retries("en-US", retries),
  en.server.canceled("en-US", canceled),
];

/** Takes the only sort away through the Sort menu. */
async function takeSortAway(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText(en.common.sortControl));
  await user.selectOptions(
    await screen.findByRole("combobox", { name: en.common.sortColumn(1) }),
    "",
  );
}

/** Which of the requests sent were told to fail. */
const toldToFail = () => sent.map(({ query }) => query.get("fail") === "1");

describe("ServerPage failure button", () => {
  it("fails the request that replaces the one first told to", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(failButton());
    expect(failButton()).toHaveAttribute("aria-pressed", "true");
    expect(sent).toHaveLength(1);

    await user.click(next());
    const first = await request(1);
    await user.click(next());
    await request(2);

    expect(first.signal?.aborted).toBe(true);
    expect(counts()).toEqual(counted(0, 1));
    expect(failButton()).toHaveAttribute("aria-pressed", "true");

    await failForGood(2);

    expect(toldToFail()).toEqual([false, true, true, true, true, true]);
    expect(counts()).toEqual(counted(3, 1));
    expect(failButton()).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.common.error(en.films.datasetError.status("en-US", 503)),
    );

    await user.click(button(en.common.retry));
    await answer(6, 3);

    expect(toldToFail()[6]).toBe(false);
    expect(screen.getByText("Page 3 film 1")).toBeInTheDocument();
  });

  it("leaves a request already under way alone", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(next());
    const underWay = await request(1);

    await user.click(failButton());

    expect(failButton()).not.toHaveAttribute("aria-disabled");
    expect(underWay.signal?.aborted).toBe(false);
    expect(sent).toHaveLength(2);

    await answer(1, 2);
    expect(screen.getByText("Page 2 film 1")).toBeInTheDocument();
    expect(failButton()).toHaveAttribute("aria-pressed", "true");

    await user.click(next());
    await request(2);

    expect(toldToFail()).toEqual([false, false, true]);
  });

  it("arms nothing when pressed twice", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);

    await user.click(failButton());
    await user.click(failButton());
    await user.click(next());
    await request(1);

    expect(failButton()).toHaveAttribute("aria-pressed", "false");
    expect(toldToFail()).toEqual([false, false]);
  });

  it("stays pressed while a request carries the failure", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(failButton());
    await user.click(next());
    await request(1);

    await user.click(failButton());

    expect(failButton()).toHaveAttribute("aria-pressed", "true");
    expect(failButton()).toHaveAttribute("aria-disabled", "true");
    expect(failButton()).toHaveFocus();
    expect(sent).toHaveLength(2);

    await failForGood(1);

    expect(toldToFail()).toEqual([false, true, true, true, true]);
    expect(failButton()).toHaveAttribute("aria-pressed", "false");
    expect(failButton()).not.toHaveAttribute("aria-disabled");
  });

  it("can be turned off once its request is given up for the rows on screen", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(failButton());
    await user.click(titleSort());
    await request(1);

    await takeSortAway(user);

    expect(failButton()).toHaveAttribute("aria-pressed", "true");
    expect(failButton()).not.toHaveAttribute("aria-disabled");

    await user.click(failButton());
    expect(failButton()).toHaveAttribute("aria-pressed", "false");
    await user.click(titleSort());
    await answer(2, 1);

    expect(toldToFail()).toEqual([false, true, false]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("ServerPage status line", () => {
  it("counts nothing for the second effect run of a strict mount", async () => {
    const user = userEvent.setup({ delay: null });
    await mount(undefined, { strict: true });
    await answer(0, 1);

    expect(counts()).toEqual(counted(0, 0));

    await user.click(next());
    await request(1);
    await user.click(button(en.common.previousPage));

    expect(counts()).toEqual(counted(0, 1));
  });

  it("groups the counts as the chosen language does", async () => {
    localStorage.setItem("yart-locale", "es");
    const { ServerControls } = await import("./ServerControls");

    render(
      <ServerControls
        delayMs={400}
        onDelayChange={() => {}}
        failPressed={false}
        failHeld={false}
        onFailPress={() => {}}
        retries={1234}
        canceled={12345}
      />,
    );

    expect(counts()).toEqual([
      es.server.retries("es-ES", 1234),
      es.server.canceled("es-ES", 12345),
    ]);
    expect(counts()[1]).toContain("12.345");
  });

  it("reads in the chosen language, with that language's spacing", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    expect(counts()).toEqual(counted(0, 0));

    await user.selectOptions(
      screen.getByRole("combobox", { name: en.common.languageName }),
      "fr",
    );

    const french = [
      fr.server.retries("fr-FR", 0),
      fr.server.canceled("fr-FR", 0),
    ];
    for (const sentence of french) expect(sentence).toContain("\u202f:");
    expect(counts()).toEqual(french);
    expect(
      screen.getByRole("group", { name: fr.server.controls }),
    ).toBeInTheDocument();
  });
});

/** The select that sets how long the mock server takes. */
const delaySelect = () =>
  screen.getByRole("combobox", { name: en.server.delay });

describe("ServerPage delay", () => {
  it("starts at 400 ms, and a new one waits for the next request", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    const first = await request(0);

    expect(delaySelect()).toHaveValue("400");
    expect(first.query.get("delay")).toBe("400");
    expect(
      within(delaySelect())
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(
      [0, 400, 1000, 3000].map((ms) => en.server.delayOption("en-US", ms)),
    );
    await answer(0, 1);

    await user.selectOptions(delaySelect(), "3000");
    expect(sent).toHaveLength(1);

    await user.click(next());
    const second = await request(1);

    expect(second.query.get("delay")).toBe("3000");
    expect(window.location.search).toBe("?page=2");
  });

  it("counts a slow request that a search replaces", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.selectOptions(delaySelect(), "3000");
    await user.click(next());
    const slow = await request(1);

    await user.type(searchBox(), "man");
    await request(2);

    expect(slow.signal?.aborted).toBe(true);
    expect(counts()).toEqual(counted(0, 1));
  });
});

describe("ServerPage copy", () => {
  it("shows its own heading and says a filter can empty the view", async () => {
    await mount();
    const { resolve } = await request(0);
    await settle(() =>
      resolve(
        Response.json({
          rows: [],
          rowCount: 0,
          page: 1,
          pageSize: 10,
          filterValues: [],
        }),
      ),
    );

    expect(
      screen.getByRole("heading", { name: en.server.appTitle }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.server.emptyAnnouncement)).toBeInTheDocument();
  });
});

describe("ServerPage failures", () => {
  const { datasetError } = en.films;

  it.each([
    [
      "an error status",
      (failed: Sent) => failed.resolve(new Response(null, { status: 500 })),
      datasetError.status("en-US", 500),
      3,
    ],
    [
      "a dropped connection",
      (failed: Sent) => failed.reject(new TypeError("Failed to fetch")),
      datasetError.transport("en-US", 0),
      3,
    ],
    [
      "a page of HTML",
      (failed: Sent) => failed.resolve(new Response("<!doctype html>")),
      datasetError.invalid("en-US", 0),
      0,
    ],
  ])("says so after %s, and Retry asks once", async (...args) => {
    const [, arrive, sentence, retries] = args;
    const user = userEvent.setup({ delay: null });
    await mount();

    await failForGood(0, arrive, retries);

    expect(screen.getByRole("alert")).toHaveTextContent(
      en.common.error(sentence),
    );
    expect(sent).toHaveLength(retries + 1);

    await user.click(button(en.common.retry));
    // The button goes away, so the search box takes its focus.
    expect(searchBox()).toHaveFocus();
    await answer(retries + 1, 1);

    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(sent).toHaveLength(retries + 2);
  });

  it("starts the server again on Retry when the start failed", async () => {
    const user = userEvent.setup({ delay: null });
    startWorker.mockRejectedValueOnce(new Error("no worker"));
    await mount();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.common.error(datasetError.transport("en-US", 0)),
    );
    expect(sent).toHaveLength(0);

    await user.click(button(en.common.retry));
    await answer(0, 1);

    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(startWorker).toHaveBeenCalledTimes(2);
  });

  it("asks anew, not told to fail, for a failed view that was left", async () => {
    const user = userEvent.setup({ delay: null });
    await mount();
    await answer(0, 1);
    await user.click(failButton());
    await user.click(titleSort());
    await failForGood(1);
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await takeSortAway(user);

    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(busy()).toBe("false");
    expect(sent).toHaveLength(5);

    await user.click(titleSort());
    const again = await request(5);

    expect(again.query.has("fail")).toBe(false);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(busy()).toBe("true");
    expect(sent).toHaveLength(6);
  });
});
