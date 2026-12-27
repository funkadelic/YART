import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en } from "../../i18n/catalogs/en";
import { es } from "../../i18n/catalogs/es";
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
async function mount(onRender: () => void = () => {}) {
  const { ServerPage } = await import("./ServerPage");
  render(
    <Profiler id="page" onRender={onRender}>
      <ServerPage />
    </Profiler>,
  );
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    ],
    [
      "a dropped connection",
      (failed: Sent) => failed.reject(new TypeError("Failed to fetch")),
      datasetError.transport("en-US", 0),
    ],
    [
      "a page of HTML",
      (failed: Sent) => failed.resolve(new Response("<!doctype html>")),
      datasetError.invalid("en-US", 0),
    ],
  ])("says so after %s, and Retry asks once", async (_, arrive, sentence) => {
    const user = userEvent.setup();
    await mount();
    const failed = await request(0);
    await settle(() => arrive(failed));

    expect(screen.getByRole("alert")).toHaveTextContent(
      en.common.error(sentence),
    );

    await user.click(button(en.common.retry));
    // The button goes away, so the search box takes its focus.
    expect(searchBox()).toHaveFocus();
    await answer(1, 1);

    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(sent).toHaveLength(2);
  });

  it("starts the server again on Retry when the start failed", async () => {
    const user = userEvent.setup();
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

  it("asks anew for a view that failed and was left", async () => {
    const user = userEvent.setup();
    await mount();
    await answer(0, 1);
    await user.click(titleSort());
    const failed = await request(1);
    await settle(() => failed.resolve(new Response(null, { status: 500 })));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByText(en.common.sortControl));
    await user.selectOptions(
      await screen.findByRole("combobox", { name: en.common.sortColumn(1) }),
      "",
    );

    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(busy()).toBe("false");
    expect(sent).toHaveLength(2);

    await user.click(titleSort());
    await request(2);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Page 1 film 1")).toBeInTheDocument();
    expect(busy()).toBe("true");
    expect(sent).toHaveLength(3);
  });
});
