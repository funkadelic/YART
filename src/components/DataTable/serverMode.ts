/** The total a server counted, and which page of it `rows` is. */
export interface ServerMode {
  readonly rowCount: number;
  readonly page: number;
  readonly pageSize: number;
}

/** A host's number as a whole one no lower than the floor, which NaN and Infinity read as. */
function whole(value: number, floor: number): number {
  return Number.isFinite(value) ? Math.max(Math.trunc(value), floor) : floor;
}

/**
 * The total and first row of the page on screen, and the pager's position, which
 * follows what was asked for while that is loading.
 */
export function serverView(
  server: ServerMode,
  asked: { readonly page: number; readonly pageSize: number },
  loading: boolean,
) {
  const total = whole(server.rowCount, 0);
  const { page, pageSize } = loading ? asked : server;
  return {
    total,
    firstRow: (whole(server.page, 1) - 1) * whole(server.pageSize, 1) + 1,
    page: whole(page, 1),
    totalPages: Math.max(1, Math.ceil(total / whole(pageSize, 1))),
  };
}
