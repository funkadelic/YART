import type { ColumnFilterValues, ServerMode } from "yet-another-react-table";

import type { Film } from "../../api/getFilms";
import { DatasetError } from "../../data/loadEnvelope";
import type { FilmColumnId } from "../films/filmColumns";

/** The server's answer: one page of films, the total, its place and the lists. */
export interface PageAnswer extends ServerMode {
  readonly rows: readonly Film[];
  readonly filterValues: readonly ColumnFilterValues<FilmColumnId>[];
}

/** The wait before each retry of a failed request, in milliseconds. */
const RETRY_WAITS_MS = [500, 1_000, 2_000];

/** The one start of the mock server, shared by every request. */
let worker: Promise<void> | undefined;

/** Imported on demand, so the mock server is a chunk of its own. */
async function startMockServer() {
  const { startWorker } = await import("./mocks/browser");
  await startWorker();
}

/** Starts the mock server once. A failed start is dropped, so Retry tries again. */
function startOnce() {
  worker ??= startMockServer().catch((cause: unknown) => {
    worker = undefined;
    throw cause;
  });
  return worker;
}

/** A request that got no answer to use. */
const transportError = (cause: unknown) =>
  new DatasetError("transport", 0, "The page could not be requested", {
    cause,
  });

/** One attempt at an address. Rejects with a `DatasetError`. */
async function attemptPage(
  url: string,
  signal: AbortSignal,
): Promise<PageAnswer> {
  try {
    const response = await fetch(url, { signal });

    if (!response.ok) {
      throw new DatasetError(
        "status",
        response.status,
        "The server answered with an error status",
      );
    }

    // A host that answers every path with a page of its own fails to parse.
    // Anything else is the download stopping partway.
    return (await response.json().catch((cause: unknown) => {
      if (!(cause instanceof SyntaxError)) throw cause;
      throw new DatasetError("invalid", 0, "The answer is not JSON", { cause });
    })) as PageAnswer;
  } catch (cause) {
    throw cause instanceof DatasetError ? cause : transportError(cause);
  }
}

/** Whether asking again could help: no answer, or the server's own failure. */
const isRetryable = ({ code, detail }: DatasetError) =>
  code === "transport" || detail >= 500;

/** Waits, rejecting at once with the signal's reason when it aborts. */
function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    /** Ends the wait and drops its timer. */
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason as Error);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** How one request is made. */
export interface RequestOptions {
  readonly signal: AbortSignal;
  /** How long the mock server takes over each attempt, in milliseconds. */
  readonly delay?: number;
  /** Asks the mock server to fail every attempt. */
  readonly fail?: boolean;
  /** Called as each retry starts. */
  readonly onRetry?: () => void;
}

/** Asks the server for the page a query names, retrying temporary failures. */
export async function requestPage(
  query: string,
  { signal, delay = 0, fail = false, onRetry }: RequestOptions,
): Promise<PageAnswer> {
  try {
    await startOnce();
    // The start cannot be canceled, so the signal is checked after it.
    signal.throwIfAborted();
  } catch (cause) {
    throw transportError(cause);
  }

  const url = `./api/films?${query}&delay=${delay}${fail ? "&fail=1" : ""}`;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await attemptPage(url, signal);
    } catch (cause) {
      const ms = RETRY_WAITS_MS[attempt];
      // An aborted request is not a failure, so it is never tried again.
      const final = signal.aborted || !isRetryable(cause as DatasetError);
      if (ms === undefined || final) throw cause;
      await wait(ms, signal);
      onRetry?.();
    }
  }
}
