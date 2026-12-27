import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Profiler } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en } from "../../i18n/catalogs/en";
import { es } from "../../i18n/catalogs/es";
import { FILM_FIXTURE } from "../../test/filmFixture";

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
function pageOf(page: number) {
  const rows = FILM_FIXTURE.slice(0, 10).map((film, at) => ({
    ...film,
    title: `Page ${page} film ${at + 1}`,
  }));
  return Response.json({ rows, rowCount: 35, page, pageSize: 10 });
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
async function answer(at: number, page: number) {
  const { resolve } = await request(at);
  await settle(() => resolve(pageOf(page)));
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

describe("ServerPage copy", () => {
  it("shows its own heading and says a filter can empty the view", async () => {
    await mount();
    const { resolve } = await request(0);
    await settle(() =>
      resolve(Response.json({ rows: [], rowCount: 0, page: 1, pageSize: 10 })),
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
