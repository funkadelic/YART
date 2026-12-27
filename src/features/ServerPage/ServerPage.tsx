import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  DataTable,
  SearchInput,
  serializeTableState,
} from "yet-another-react-table";

import { useLocale } from "../../hooks/useLocale";
import { datasetErrorText } from "../../i18n/datasetErrorText";
import styles from "../DatasetPage/DatasetPage.module.scss";
import { FILM_COLUMN_IDS, filmRowId } from "../films/filmColumns";
import { RootLayout } from "../RootLayout";
import { buildSearchLabels, buildTableLabels } from "../tableLabels";
import { useTableView } from "../useTableView";
import { requestPage, type PageAnswer } from "./requestPage";
import { ServerControls } from "./ServerControls";
import { buildServerColumns } from "./serverColumns";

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
const NO_ANSWER: PageAnswer = {
  rows: [],
  rowCount: 0,
  page: 0,
  pageSize: 0,
  filterValues: [],
};

/** A press of the fail button: off, waiting for a request, or taken by one. */
type Failure = "off" | "armed" | { readonly takenBy: string };

/** What the mock server is told, and the counts of retries and cancels. */
interface Network {
  readonly delayMs: number;
  readonly failure: Failure;
  readonly retries: number;
  readonly canceled: number;
}

/** The network as the page opens. */
const AT_OPEN: Network = {
  delayMs: 400,
  failure: "off",
  retries: 0,
  canceled: 0,
};

/** The request state the shell keeps, and the ways to move it. */
interface ServerViewProps {
  readonly answered: Answered | null;
  readonly failed: Failed | null;
  readonly onAnswer: (answered: Answered) => void;
  readonly onFailure: Dispatch<SetStateAction<Failed | null>>;
  readonly network: Network;
  readonly onNetwork: Dispatch<SetStateAction<Network>>;
}

/** A film table whose pages come from a server, one at a time. */
export function ServerPage() {
  // Above the layout's error boundary, so a reset keeps the answer and counts.
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [network, setNetwork] = useState(AT_OPEN);

  return (
    <RootLayout domain="server">
      <ServerView
        answered={answered}
        failed={failed}
        onAnswer={setAnswered}
        onFailure={setFailed}
        network={network}
        onNetwork={setNetwork}
      />
    </RootLayout>
  );
}

/** Asks for the page the view names. */
function ServerView({
  answered,
  failed,
  onAnswer,
  onFailure,
  network,
  onNetwork,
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
  const searchLabels = useMemo(
    () => buildSearchLabels(catalog, "films"),
    [catalog],
  );
  const columns = useMemo(
    () => buildServerColumns(catalog, tag),
    [catalog, tag],
  );
  // The address does not wait for a sort: it names what was asked for.
  const { state, tableProps, searchBox, focusSearch } = useTableView({
    page: "server",
    columnIds: FILM_COLUMN_IDS,
    columns,
    waitsForSort: false,
  });

  // Hidden columns stay out, so hiding one asks for nothing. The language goes
  // in, because the server sorts with it.
  const params = new URLSearchParams(
    serializeTableState({ ...state, hiddenColumnIds: [] }, "", columns),
  );
  params.set("locale", tag);
  const request = params.toString();

  // Derived, never set in an effect: the table's own effect runs first and
  // would report a sort settled over the old rows.
  const error = failed?.request === request ? failed.error : null;
  const loading = error === null && answered?.request !== request;

  // a11y: the button may not read unpressed while a failure is still coming.
  const { failure } = network;
  const failHeld =
    loading && typeof failure === "object" && failure.takenBy === request;

  /** Arms the failure, or takes back one that no request is carrying. */
  const handleFailPress = () => {
    if (failHeld) return;
    onNetwork((kept) => ({
      ...kept,
      failure: kept.failure === "off" ? "armed" : "off",
    }));
  };

  /** Read as a request starts, so changing a control asks for nothing. */
  const readControls = useEffectEvent(() => ({
    delay: network.delayMs,
    fail: failure !== "off",
  }));
  /** Whether the view still wants a request. */
  const isWanted = useEffectEvent((asked: string) => asked === request);

  useEffect(() => {
    // Dropped here, not on an answer: going back to the view on screen fetches
    // nothing, and its old failure would show on the next visit.
    onFailure((kept) => (kept?.request === request ? kept : null));
    if (!loading) return;

    // Nothing a replaced request brings back reaches the screen.
    const controller = new AbortController();
    const { signal } = controller;
    const { delay, fail } = readControls();
    // A replaced request's failure passes to this one, so no press is lost.
    if (fail) {
      onNetwork((kept) => ({ ...kept, failure: { takenBy: request } }));
    }
    let finished = false;
    requestPage(request, {
      signal,
      delay,
      fail,
      onRetry: () =>
        onNetwork((kept) => ({ ...kept, retries: kept.retries + 1 })),
    }).then(
      (answer) => {
        finished = true;
        if (!signal.aborted) onAnswer({ request, answer });
      },
      (error: Error) => {
        finished = true;
        if (signal.aborted) return;
        if (fail) onNetwork((kept) => ({ ...kept, failure: "off" }));
        onFailure({ request, error });
      },
    );
    return () => {
      controller.abort();
      // Strict mode runs the effect again for a request still wanted.
      if (!finished && !isWanted(request)) {
        onNetwork((kept) => ({ ...kept, canceled: kept.canceled + 1 }));
      }
    };
  }, [loading, request, onAnswer, onFailure, onNetwork]);

  /** Clearing the failure makes the request wanted and unanswered again. */
  const handleRetry = useCallback(() => {
    // a11y: the retry button goes away, so focus leaves it first.
    focusSearch();
    onFailure(null);
  }, [focusSearch, onFailure]);

  const shown = answered?.answer ?? NO_ANSWER;

  return (
    <>
      <h1>{catalog.server.appTitle}</h1>
      <div className={styles.container}>
        <ServerControls
          delayMs={network.delayMs}
          onDelayChange={(delayMs) =>
            onNetwork((kept) => ({ ...kept, delayMs }))
          }
          failPressed={failure !== "off"}
          failHeld={failHeld}
          onFailPress={handleFailPress}
          retries={network.retries}
          canceled={network.canceled}
        />
        <DataTable
          search={<SearchInput {...searchBox} labels={searchLabels} />}
          server={shown}
          rows={shown.rows}
          filterValues={shown.filterValues}
          columns={columns}
          getRowId={filmRowId}
          {...tableProps}
          stickyHeader
          pinFirstColumn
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
