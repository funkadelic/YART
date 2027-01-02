import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  type Dispatch,
} from "react";
import { DataTable, SearchInput, type Column } from "yet-another-react-table";

import {
  INITIAL_APP_STATE,
  applyAppAction,
  type AppAction,
  type AppState,
} from "../../appState";
// Taken from the shared loader, never from a dataset seam, which would pull
// that dataset into the chunk both entries share.
import { DatasetError } from "../../data/loadEnvelope";
import { useLocale } from "../../hooks/useLocale";
import type { Catalog, DomainId } from "../../i18n/catalogs/en";
import { datasetErrorText } from "../../i18n/datasetErrorText";
import { RootLayout } from "../RootLayout";
import { buildSearchLabels, buildTableLabels } from "../tableLabels";
import { useTableView } from "../useTableView";
import styles from "./DatasetPage.module.scss";

/**
 * What one dataset page needs. Declare it at module scope, because each
 * function's identity is a memo or effect key.
 */
export interface DatasetConfig<T, Id extends string> {
  readonly domain: DomainId;
  readonly search: (params: {
    readonly searchTerm: string;
  }) => Promise<readonly T[]>;
  readonly buildColumns: (
    catalog: Catalog,
    tag: string,
  ) => readonly Column<T, Id>[];
  readonly getRowId: (row: T) => string;
  readonly columnIds: readonly Id[];
}

interface DatasetPageProps<T, Id extends string> {
  readonly config: DatasetConfig<T, Id>;
}

/** The page's props plus the request state the shell keeps above it. */
interface DatasetViewProps<T, Id extends string> extends DatasetPageProps<
  T,
  Id
> {
  readonly request: AppState<T>;
  readonly dispatch: Dispatch<AppAction<T>>;
}

/**
 * One generic page per dataset. It keeps the fetched rows above the layout's
 * error boundary and renders everything built from the address below it.
 */
export function DatasetPage<T, Id extends string>({
  config,
}: DatasetPageProps<T, Id>) {
  // The row type is supplied here because the initial state is typed over no
  // row, and inference would pin the reducer to that.
  const [request, dispatch] = useReducer(applyAppAction<T>, INITIAL_APP_STATE);

  return (
    <RootLayout domain={config.domain}>
      <DatasetView config={config} request={request} dispatch={dispatch} />
    </RootLayout>
  );
}

/**
 * Owns the fetch and, through `useTableView`, the view. Under the boundary, so a
 * reset remounts it and re-reads the last committed address.
 */
function DatasetView<T, Id extends string>({
  config,
  request,
  dispatch,
}: DatasetViewProps<T, Id>) {
  // Destructured so every dependency array names a function or a string.
  const { domain, search, buildColumns, getRowId, columnIds } = config;

  // The one place below the header that subscribes to the locale. Everything
  // the table package renders takes its strings as props.
  const { catalog, tag } = useLocale();

  // The documented exception to module-scope label objects. The table holds
  // this across renders and several entries are closures, so its identity has
  // to move when the locale does and must not move otherwise.
  const labels = useMemo(
    () => buildTableLabels(catalog, domain, tag),
    [catalog, domain, tag],
  );

  // Keyed on the catalog alone, because neither entry weaves a number, so the
  // tag would make no difference to either.
  const searchLabels = useMemo(
    () => buildSearchLabels(catalog, domain),
    [catalog, domain],
  );

  // Keyed on exactly the two values the labels are. An array identity that
  // moved on its own would re-sort fifty thousand rows for nothing.
  const columns = useMemo(
    () => buildColumns(catalog, tag),
    [buildColumns, catalog, tag],
  );

  const { state, tableProps, searchBox, focusSearch } = useTableView({
    page: domain,
    columnIds,
    columns,
    waitsForSort: true,
  });

  const { rows, error, loading, datasetReady, retryAttempt } = request;

  // The committed term has one owner, the view state, so a sort or a page
  // change never re-runs the search.
  const { query } = state;

  useEffect(() => {
    // The fetch sits in the effect so this one flag guards every write below.
    // A result arriving after cleanup belongs to a search already moved past.
    let ignore = false;

    // Clear the last failure as the new attempt starts, so a retry does not
    // leave the old error on screen beside the new load.
    dispatch({ type: "attempt" });

    search({ searchTerm: query })
      .then((searchResult) => {
        if (ignore) return;
        dispatch({ type: "resolved", rows: searchResult });
      })
      .catch((err: unknown) => {
        if (ignore) return;
        if (err instanceof Error) {
          dispatch({ type: "failed", error: err });
        } else {
          // A rejection carrying no error, which only a stubbed seam produces.
          // It enters state as a dataset error so a sentence always exists.
          dispatch({
            type: "failed",
            error: new DatasetError(
              "unexpected",
              0,
              "The search rejected with something that was not an error",
            ),
          });
        }
      })
      .finally(() => {
        if (ignore) return;
        dispatch({ type: "settled" });
      });

    return () => {
      ignore = true;
    };
  }, [dispatch, search, query, retryAttempt]);

  /** a11y: focus leaves Retry first; manual, so a broken deploy stays visible. */
  const handleRetry = useCallback(() => {
    focusSearch();
    dispatch({ type: "retry" });
  }, [focusSearch, dispatch]);

  // Derived during render. The catch sits inside the fetch effect, and reading
  // the catalog there would make the locale a dependency of that effect.
  const errorMessage =
    error === null ? null : datasetErrorText(error, catalog[domain], tag);

  return (
    <>
      <h1>{catalog[domain].appTitle}</h1>
      <div className={styles.container}>
        <DataTable
          search={<SearchInput {...searchBox} labels={searchLabels} />}
          rows={rows}
          columns={columns}
          getRowId={getRowId}
          {...tableProps}
          stickyHeader
          pinFirstColumn
          exportFileName={`${domain}.csv`}
          loading={loading}
          datasetReady={datasetReady}
          errorMessage={errorMessage}
          onRetry={handleRetry}
          labels={labels}
        />
      </div>
    </>
  );
}
