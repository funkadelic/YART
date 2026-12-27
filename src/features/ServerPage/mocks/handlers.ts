import { http, HttpResponse } from "msw/http";
import { DEFAULT_TABLE_STATE, parseTableState } from "yet-another-react-table";

import { getFilms } from "../../../api/getFilms";
import { sortRows } from "../../../components/DataTable/sortRows";
import { effectiveSorts } from "../../../components/DataTable/tableState";
import { paginate } from "../../../components/paginate";
import { en } from "../../../i18n/catalogs/en";
import { resolveLocale } from "../../../i18n/resolveLocale";
import {
  FILM_COLUMN_IDS,
  buildFilmColumns,
  filmRowId,
} from "../../films/filmColumns";
import type { PageAnswer } from "../requestPage";

/** The mock server: reads the view off the query, then searches, sorts and pages. */
export const handlers = [
  // Relative, so it answers under the sub-path the demo is published on.
  http.get("./api/films", async ({ request }) => {
    const { search, searchParams } = new URL(request.url);
    // Negotiated, so no text from the query reaches a collator.
    const { tag } = resolveLocale("system", searchParams.getAll("locale"));
    const columns = buildFilmColumns(en, tag);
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
    const { paginatedData, effectivePage } = paginate(
      sortRows(films, keys, filmRowId),
      view.page,
      view.pageSize,
    );

    return HttpResponse.json<PageAnswer>({
      rows: paginatedData,
      rowCount: films.length,
      page: effectivePage,
      pageSize: view.pageSize,
    });
  }),
];
