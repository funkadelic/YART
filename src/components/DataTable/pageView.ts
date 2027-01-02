import { paginate } from "../paginate.js";
import { serverView, type ServerMode } from "./serverMode.js";

/** The rows to render and the numbers describing them, from a server or sliced here. */
export function pageView<T>(
  server: ServerMode | undefined,
  rows: readonly T[],
  page: number,
  pageSize: number,
  asking: boolean,
) {
  if (server) {
    const view = serverView(server, { page, pageSize }, asking);
    // Decided by the total, since a page past the end can be empty on its own.
    return { ...view, rows, empty: view.total === 0 };
  }
  const slice = paginate(rows, page, pageSize);
  return {
    rows: slice.paginatedData,
    total: rows.length,
    firstRow: (slice.effectivePage - 1) * pageSize + 1,
    page: slice.effectivePage,
    totalPages: slice.totalPages,
    empty: slice.paginatedData.length === 0,
  };
}

/**
 * Whether to show the loading label. Not decided by loading alone, or a refetch
 * would replace the table; work over an empty result has nothing else to show.
 */
export function nothingYet(
  datasetReady: boolean,
  working: boolean,
  total: number,
): boolean {
  return !datasetReady || (working && total === 0);
}
