import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestPage } from "./requestPage";

/** Stands in for the mock server's start, which jsdom cannot run. */
const startWorker = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("./mocks/browser", () => ({ startWorker }));

/** The fetch each case scripts, one outcome per attempt. */
const fetched = vi.fn<typeof fetch>();

beforeEach(() => {
  startWorker.mockReset().mockResolvedValue();
  fetched.mockReset();
  vi.stubGlobal("fetch", fetched);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A good answer, as much of one as these cases read. */
const good = () => Response.json({ rowCount: 1 });

/** An answer with an error status and nothing else. */
const failing = (status: number) => new Response(null, { status });

/** A fetch that never answers. As the platform's own does, an abort rejects it. */
const stalled: typeof fetch = (_, init) =>
  new Promise((_resolve, reject) => {
    const signal = init!.signal!;
    signal.addEventListener("abort", () => reject(signal.reason as Error));
  });

/** Runs the faked clock on, with everything it wakes. */
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** The query of each attempt, oldest first. */
const asked = () => fetched.mock.calls.map(([url]) => url as string);

/** Starts a request and lets its first attempt go out. */
async function start(options: Partial<Parameters<typeof requestPage>[1]> = {}) {
  const controller = new AbortController();
  const answer = requestPage("page=2", {
    signal: controller.signal,
    ...options,
  });
  // Handled here, so a rejection the case reads later is never unhandled.
  const outcome = answer.then(
    (value) => ({ value, error: undefined }),
    (error: unknown) => ({ value: undefined, error }),
  );
  let done = false;
  void outcome.then(() => {
    done = true;
  });
  await vi.dynamicImportSettled();
  await advance(0);
  return { controller, outcome, done: () => done };
}

// First, because the start is shared once it has succeeded.
describe("requestPage with no mock server", () => {
  it("does not retry a worker that did not start", async () => {
    startWorker.mockRejectedValue(new Error("no worker"));
    const onRetry = vi.fn();

    const { outcome } = await start({ onRetry });

    expect((await outcome).error).toMatchObject({ code: "transport" });
    expect(fetched).not.toHaveBeenCalled();
    expect(onRetry).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up on a start that stalls, reloads if asked again, and uses a late one", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });
    let finish = () => {};
    startWorker.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    fetched.mockResolvedValue(good());
    const { outcome, done } = await start();

    await advance(59_999);
    expect(done()).toBe(false);
    await advance(1);
    expect((await outcome).error).toMatchObject({ code: "transport" });
    expect(reload).not.toHaveBeenCalled();

    await start();
    expect(reload).toHaveBeenCalledOnce();
    expect(fetched).not.toHaveBeenCalled();

    finish();
    await advance(0);
    const late = await start();

    expect((await late.outcome).value).toEqual({ rowCount: 1 });
    expect(reload).toHaveBeenCalledOnce();
    expect(startWorker).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("requestPage time limit", () => {
  it("retries a request that got no answer in time", async () => {
    fetched.mockImplementationOnce(stalled).mockResolvedValueOnce(good());
    const onRetry = vi.fn();
    const { outcome } = await start({ onRetry });

    await advance(14_999 + 500);
    expect(onRetry).not.toHaveBeenCalled();
    await advance(1);

    expect((await outcome).value).toEqual({ rowCount: 1 });
    expect(onRetry).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up when every attempt stalls", async () => {
    fetched.mockImplementation(stalled);
    const { outcome, done } = await start();

    await advance(4 * 15_000 + 3_500 - 1);
    expect(done()).toBe(false);
    await advance(1);

    expect((await outcome).error).toMatchObject({ code: "transport" });
    expect(fetched).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("covers a body that stalls after the headers", async () => {
    fetched.mockImplementationOnce((url, init) => {
      const response = good();
      vi.spyOn(response, "json").mockImplementation(() => stalled(url, init));
      return Promise.resolve(response);
    });
    fetched.mockResolvedValueOnce(good());
    const { outcome } = await start();

    await advance(15_500);

    expect((await outcome).value).toEqual({ rowCount: 1 });
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});

describe("requestPage retries", () => {
  it("answers after two failures, waiting longer each time", async () => {
    fetched
      .mockResolvedValueOnce(failing(503))
      .mockResolvedValueOnce(failing(503))
      .mockResolvedValueOnce(good());
    const onRetry = vi.fn();
    const { outcome } = await start({ onRetry });

    await advance(499);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
    await advance(1);
    expect(fetched).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    await advance(999);
    expect(fetched).toHaveBeenCalledTimes(2);
    await advance(1);

    expect((await outcome).value).toEqual({ rowCount: 1 });
    expect(fetched).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("gives up after three retries with the last status", async () => {
    fetched.mockImplementation(() => Promise.resolve(failing(503)));
    const { outcome } = await start();

    for (const wait of [500, 1_000, 2_000]) await advance(wait);

    expect((await outcome).error).toMatchObject({
      code: "status",
      detail: 503,
    });
    expect(fetched).toHaveBeenCalledTimes(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("retries a dropped connection", async () => {
    fetched
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(good());
    const { outcome } = await start();

    await advance(500);

    expect((await outcome).value).toEqual({ rowCount: 1 });
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("retries an answer whose body stopped partway", async () => {
    const cut = good();
    vi.spyOn(cut, "json").mockRejectedValue(new TypeError("network error"));
    fetched.mockResolvedValueOnce(cut).mockResolvedValueOnce(good());
    const { outcome } = await start();

    await advance(500);

    expect((await outcome).value).toEqual({ rowCount: 1 });
  });

  it.each([
    ["a 404", () => failing(404), "status"],
    ["a page of HTML", () => new Response("<!doctype html>"), "invalid"],
  ])("does not retry %s", async (_, response, code) => {
    fetched.mockResolvedValue(response());

    const { outcome } = await start();

    expect((await outcome).error).toMatchObject({ code });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sends the delay with every attempt", async () => {
    fetched.mockResolvedValueOnce(failing(503)).mockResolvedValueOnce(good());

    await start({ delay: 250 });
    await advance(500);

    expect(asked()).toEqual(Array(2).fill("./api/films?page=2&delay=250"));
  });

  it("asks every attempt to fail, and none unless told", async () => {
    fetched.mockImplementation(() => Promise.resolve(failing(503)));
    await start({ fail: true });
    for (const wait of [500, 1_000, 2_000]) await advance(wait);

    expect(asked()).toEqual(Array(4).fill("./api/films?page=2&delay=0&fail=1"));

    fetched.mockReset().mockResolvedValue(good());
    await start();

    expect(asked()).toEqual(["./api/films?page=2&delay=0"]);
  });
});

describe("requestPage abort", () => {
  it("rejects at once when aborted during a request, and asks no more", async () => {
    fetched.mockImplementation(stalled);
    const onRetry = vi.fn();
    const { controller, done } = await start({ onRetry });

    controller.abort();
    await advance(0);

    expect(done()).toBe(true);
    await advance(10_000);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects at once when aborted during a wait, and leaves no timer", async () => {
    fetched.mockResolvedValue(failing(503));
    const onRetry = vi.fn();
    const { controller, outcome, done } = await start({ onRetry });
    expect(vi.getTimerCount()).toBe(1);

    controller.abort();
    await advance(0);

    expect(done()).toBe(true);
    expect((await outcome).error).toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
    await advance(10_000);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });
});
