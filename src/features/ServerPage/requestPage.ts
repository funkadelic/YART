import type { ServerMode } from "yet-another-react-table";

import type { Film } from "../../api/getFilms";
import { DatasetError } from "../../data/loadEnvelope";

/** The server's answer: one page of films, the total, and which page it is. */
export interface PageAnswer extends ServerMode {
  readonly rows: readonly Film[];
}

/** The one start of the mock server, shared by every request. */
let worker: Promise<void> | undefined;

/** Imported on demand, so the mock server is a chunk of its own. */
async function startMockServer() {
  const { startWorker } = await import("./mocks/browser");
  await startWorker();
}

/** Asks the server for the page a query names. Rejects with a `DatasetError`. */
export async function requestPage(query: string): Promise<PageAnswer> {
  try {
    await (worker ??= startMockServer());
    const response = await fetch(`./api/films?${query}`);

    if (!response.ok) {
      throw new DatasetError(
        "status",
        response.status,
        "The server answered with an error status",
      );
    }

    return (await response.json()) as PageAnswer;
  } catch (cause) {
    if (cause instanceof DatasetError) throw cause;
    throw new DatasetError("transport", 0, "The page could not be requested", {
      cause,
    });
  }
}
