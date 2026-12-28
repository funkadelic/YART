import type { Column } from "yet-another-react-table";

import type { Film } from "../../api/getFilms";
import type { Catalog } from "../../i18n/catalogs/en";
import { buildFilmColumns, type FilmColumnId } from "../films/filmColumns";

/** The film columns plus a year list and a runtime range, for page and server alike. */
export function buildServerColumns(catalog: Catalog, tag: string) {
  return buildFilmColumns(catalog, tag).map(
    (column): Column<Film, FilmColumnId> => {
      if (column.id === "year") {
        const read = (film: Film) => String(film.year ?? "");
        return { ...column, filter: { type: "values", read } };
      }
      if (column.id === "runtime") {
        // NaN, so a film without a runtime is in no range.
        const read = (film: Film) => film.runtime ?? Number.NaN;
        return { ...column, filter: { type: "range", read } };
      }
      return column;
    },
  );
}
