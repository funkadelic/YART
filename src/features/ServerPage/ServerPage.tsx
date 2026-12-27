import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  DEFAULT_TABLE_STATE,
  DataTable,
  applyTableAction,
  serializeTableState,
  type ColumnSort,
  type TableState,
} from "yet-another-react-table";

import { useLocale } from "../../hooks/useLocale";
import { datasetErrorText } from "../../i18n/datasetErrorText";
import styles from "../DatasetPage/DatasetPage.module.scss";
import {
  buildFilmColumns,
  filmRowId,
  type FilmColumnId,
} from "../films/filmColumns";
import { RootLayout } from "../RootLayout";
import { buildTableLabels } from "../tableLabels";
import { requestPage, type PageAnswer } from "./requestPage";

/** An answer beside the request it answered. */
interface Answered {
  readonly request: string;
  readonly answer: PageAnswer;
}

/** A failure beside the request that failed. */
interface Failed {
  readonly request: string;
  readonly error: Error;
}

/** What the table is given before the first answer. */
const NO_ANSWER: PageAnswer = { rows: [], rowCount: 0, page: 0, pageSize: 0 };

/** The request state the shell keeps, and the two ways to move it. */
interface ServerViewProps {
  readonly answered: Answered | null;
  readonly failed: Failed | null;
  readonly onAnswer: (answered: Answered) => void;
  readonly onFailure: Dispatch<SetStateAction<Failed | null>>;
}

/** A film table whose pages come from a server, one at a time. */
export function ServerPage() {
  // Above the layout's error boundary, so a reset keeps the last answer.
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);

  return (
    <RootLayout domain="server">
      <ServerView
        answered={answered}
        failed={failed}
        onAnswer={setAnswered}
        onFailure={setFailed}
      />
    </RootLayout>
  );
}

/** Owns the view state and asks for the page it names. */
function ServerView({
  answered,
  failed,
  onAnswer,
  onFailure,
}: ServerViewProps) {
  const { catalog, tag } = useLocale();
  // The film copy, except that this page's empty view can come from a filter.
  const labels = useMemo(
    () => ({
      ...buildTableLabels(catalog, "films", tag),
      emptyAnnouncement: catalog.server.emptyAnnouncement,
    }),
    [catalog, tag],
  );
  const columns = useMemo(() => buildFilmColumns(catalog, tag), [catalog, tag]);
  const [tableState, setTableState] =
    useState<TableState<FilmColumnId>>(DEFAULT_TABLE_STATE);

  // Hidden columns stay out, so hiding one asks for nothing. The language goes
  // in, because the server sorts with it.
  const params = new URLSearchParams(
    serializeTableState({ ...tableState, hiddenColumnIds: [] }, "", columns),
  );
  params.set("locale", tag);
  const request = params.toString();

  // Derived, never set in an effect: the table's own effect runs first and
  // would report a sort settled over the old rows.
  const error = failed?.request === request ? failed.error : null;
  const loading = error === null && answered?.request !== request;

  useEffect(() => {
    // Dropped here, not on an answer: going back to the view on screen fetches
    // nothing, and its old failure would greet the next visit.
    onFailure((kept) => (kept?.request === request ? kept : null));
    if (!loading) return;

    // Nothing a replaced request brings back reaches the screen.
    const controller = new AbortController();
    const { signal } = controller;
    requestPage(request, { signal }).then(
      (answer) => {
        if (!signal.aborted) onAnswer({ request, answer });
      },
      (error: Error) => {
        if (!signal.aborted) onFailure({ request, error });
      },
    );
    return () => controller.abort();
  }, [loading, request, onAnswer, onFailure]);

  /** Cycles one column's sort. */
  const handleSort = useCallback((columnId: FilmColumnId) => {
    setTableState((state) =>
      applyTableAction(state, { type: "sort", columnId }),
    );
  }, []);

  /** Takes the whole list of sorts. */
  const handleSortsChange = useCallback(
    (sorts: readonly ColumnSort<FilmColumnId>[]) => {
      setTableState((state) =>
        applyTableAction(state, { type: "sorts", sorts }),
      );
    },
    [],
  );

  /** Asks for another page. */
  const handlePageChange = useCallback((page: number) => {
    setTableState((state) => applyTableAction(state, { type: "page", page }));
  }, []);

  /** Asks for pages of another size. */
  const handlePageSizeChange = useCallback((pageSize: number) => {
    setTableState((state) =>
      applyTableAction(state, { type: "pageSize", pageSize }),
    );
  }, []);

  /** Clearing the failure makes the request wanted and unanswered again. */
  const handleRetry = useCallback(() => onFailure(null), [onFailure]);

  const shown = answered?.answer ?? NO_ANSWER;

  return (
    <>
      <h1>{catalog.server.appTitle}</h1>
      <div className={styles.container}>
        <DataTable
          server={shown}
          rows={shown.rows}
          columns={columns}
          getRowId={filmRowId}
          state={tableState}
          onSortChange={handleSort}
          onSortsChange={handleSortsChange}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          loading={loading}
          datasetReady={answered !== null}
          errorMessage={
            error === null ? null : datasetErrorText(error, catalog.films, tag)
          }
          onRetry={handleRetry}
          labels={labels}
        />
      </div>
    </>
  );
}
