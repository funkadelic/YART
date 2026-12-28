import { http, HttpResponse } from "msw/http";
import { delay } from "msw/utils/delay";
import { DEFAULT_TABLE_STATE, parseTableState } from "yet-another-react-table";

import { getFilms } from "../../../api/getFilms";
import {
  distinctValues,
  filterRows,
} from "../../../components/DataTable/filterRows";
import { sortRows } from "../../../components/DataTable/sortRows";
import { effectiveSorts } from "../../../components/DataTable/tableState";
import { paginate } from "../../../components/paginate";
import { en } from "../../../i18n/catalogs/en";
import { resolveLocale } from "../../../i18n/resolveLocale";
import { FILM_COLUMN_IDS, filmRowId } from "../../films/filmColumns";
import type { PageAnswer } from "../requestPage";
import { buildServerColumns } from "../serverColumns";

/** The longest wait a query may ask for, in milliseconds. */
const MAX_DELAY_MS = 10_000;

/** A query's wait: a whole number up to the limit, or none. */
function delayFor(text: string | null) {
  const ms = Number(text);
  return Number.isInteger(ms) && ms >= 0 && ms <= MAX_DELAY_MS ? ms : 0;
}

/** The mock server: reads the view off the query, then searches, filters, sorts and pages. */
export const handlers = [
  // Relative, so it answers under the sub-path the demo is published on.
  http.get("./api/films", async ({ request }) => {
    const { search, searchParams } = new URL(request.url);
    await delay(delayFor(searchParams.get("delay")));
    // Before any work, as a server that is down would answer.
    if (searchParams.has("fail")) {
      return new HttpResponse(null, { status: 503 });
    }
    // Negotiated, so no text from the query reaches a collator.
    const { tag } = resolveLocale("system", searchParams.getAll("locale"));
    const columns = buildServerColumns(en, tag);
    const view = {
      ...DEFAULT_TABLE_STATE,
      ...parseTableState(search, FILM_COLUMN_IDS, columns),
    };

    const keys = effectiveSorts(FILM_COLUMN_IDS, view).map(
      ({ columnId, direction }) => ({
        // Effective ids are all known.
        column: columns.find((column) => column.id === columnId)!,
        direction,
      }),
    );
    const films = await getFilms({ searchTerm: view.query }).catch(() => null);
    // The dataset did not download, which the page reports as a status.
    if (films === null) return new HttpResponse(null, { status: 500 });
    const matched = filterRows(films, columns, view.filters ?? []);
    const { paginatedData, effectivePage } = paginate(
      sortRows(matched, keys, filmRowId),
      view.page,
      view.pageSize,
    );

    return HttpResponse.json<PageAnswer>({
      rows: paginatedData,
      rowCount: matched.length,
      page: effectivePage,
      pageSize: view.pageSize,
      // From the search alone, so checking a value never shrinks its own list.
      filterValues: columns.flatMap((column) =>
        column.filter?.type === "values"
          ? [
              {
                columnId: column.id,
                values: distinctValues(films, column, column.filter.read),
              },
            ]
          : [],
      ),
    });
  }),
];
