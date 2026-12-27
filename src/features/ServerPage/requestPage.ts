import type { ColumnFilterValues, ServerMode } from "yet-another-react-table";

import type { Film } from "../../api/getFilms";
import { DatasetError } from "../../data/loadEnvelope";
import type { FilmColumnId } from "../films/filmColumns";

/** The server's answer: one page of films, the total, its place and the lists. */
export interface PageAnswer extends ServerMode {
  readonly rows: readonly Film[];
  readonly filterValues: readonly ColumnFilterValues<FilmColumnId>[];
}

/** The one start of the mock server, shared by every request. */
let worker: Promise<void> | undefined;

/** Imported on demand, so the mock server is a chunk of its own. */
async function startMockServer() {
  const { startWorker } = await import("./mocks/browser");
  await startWorker();
}

/** Starts the mock server once. A failed start is dropped, so Retry tries again. */
function startOnce() {
  return (worker ??= startMockServer().catch((cause: unknown) => {
    worker = undefined;
    throw cause;
  }));
}

/** Asks the server for the page a query names. Rejects with a `DatasetError`. */
export async function requestPage(
  query: string,
  { signal }: { readonly signal: AbortSignal },
): Promise<PageAnswer> {
  try {
    await startOnce();
    // The start cannot be canceled, so the signal is checked after it.
    signal.throwIfAborted();
    const response = await fetch(`./api/films?${query}`, { signal });

    if (!response.ok) {
      throw new DatasetError(
        "status",
        response.status,
        "The server answered with an error status",
      );
    }

    // A host that answers every path with a page of its own fails to parse.
    return (await response.json().catch((cause: unknown) => {
      throw new DatasetError("invalid", 0, "The answer is not JSON", { cause });
    })) as PageAnswer;
  } catch (cause) {
    if (cause instanceof DatasetError) throw cause;
    throw new DatasetError("transport", 0, "The page could not be requested", {
      cause,
    });
  }
}
