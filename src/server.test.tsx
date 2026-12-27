import { act, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FILM_FIXTURE } from "./test/filmFixture";

// The entry mounts on evaluation, so every case imports it afresh, as the other
// two bootstrap suites do.

/** React's act flag, which this file sets itself for a root it does not own. */
const actEnvironment = globalThis as typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean | undefined;
};

/** The container the mount case appends, held so teardown can remove it. */
let container: HTMLDivElement | null = null;

/** What the flag held before, so the file hands the global back as found. */
let previousActEnvironment: boolean | undefined;

/** The mock server's two calls, stood in for because jsdom has no worker. */
const start = vi.fn(() => Promise.resolve());
const setupWorker = vi.fn(() => ({ start }));

describe("server page bootstrap", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock("msw/browser", () => ({ setupWorker }));
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        Response.json({
          rows: FILM_FIXTURE.slice(0, 10),
          rowCount: FILM_FIXTURE.length,
          page: 1,
          pageSize: 10,
        }),
      ),
    );
    previousActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT;
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    container?.remove();
    container = null;
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("reloads the page when asked to start again after a failed start", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });
    start.mockRejectedValueOnce(new TypeError("No script"));
    const { startWorker } = await import("./features/ServerPage/mocks/browser");

    await expect(startWorker()).rejects.toThrow("No script");
    expect(reload).not.toHaveBeenCalled();

    void startWorker();
    expect(reload).toHaveBeenCalledOnce();
    expect(setupWorker).toHaveBeenCalledOnce();
  });

  it("mounts into the root and starts the mock server for this page alone", async () => {
    container = document.createElement("div");
    container.id = "root";
    document.body.appendChild(container);

    await act(async () => {
      await import("./server");
    });

    expect(await within(container).findByRole("table")).toBeInTheDocument();

    // The same instances the entry reached, since nothing was reset between.
    const { handlers } = await import("./features/ServerPage/mocks/handlers");
    expect(setupWorker).toHaveBeenCalledExactlyOnceWith(...handlers);
    expect(start).toHaveBeenCalledExactlyOnceWith({
      serviceWorker: {
        url: "./mockServiceWorker.js",
        options: { scope: "./server" },
      },
      onUnhandledFrame: "bypass",
      quiet: true,
    });
  });

  it("throws when the root container is absent, naming its own shell", async () => {
    expect(document.getElementById("root")).toBeNull();

    await expect(import("./server")).rejects.toThrow(
      "Root container is missing from server.html",
    );
  });
});
