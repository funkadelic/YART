import { activeFilters, type FilterableColumn } from "./filterRows.js";
import {
  DEFAULT_TABLE_STATE,
  PAGE_SIZE_OPTIONS,
  effectiveHiddenIds,
  type ColumnFilter,
  type TableState,
} from "./tableState.js";

/** One key carries column and direction, so the invalid pair cannot occur. */
const SORT_DESCENDING_PREFIX = "-";

/**
 * The only keys the address owns. Every other key is carried through a write.
 */
const URL_KEYS = {
  query: "q",
  sort: "sort",
  page: "page",
  size: "size",
  hidden: "hide",
} as const;

const OWNED_KEYS: readonly string[] = Object.values(URL_KEYS);

/**
 * Opens every filter key, followed by the column id. Owned only for a caller
 * that passes its columns.
 */
const FILTER_PREFIX = "filter.";

/** Trimmed as the commit trims, so a padded link seeds the settled term. */
function parseQuery<Id extends string>(
  raw: string | null,
): Partial<TableState<Id>> {
  return raw === null ? {} : { query: raw.trim() };
}

/**
 * Tries the whole token before the prefix, because an id may begin with it and
 * stripping first would leave such an id unreachable ascending.
 */
function parseSort<Id extends string>(
  raw: string | null,
  validColumnIds: readonly Id[],
): Partial<TableState<Id>> {
  if (raw === null) return {};

  const ascending = validColumnIds.find((candidate) => candidate === raw);
  if (ascending !== undefined) {
    return { sortColumnId: ascending, sortDirection: "asc" };
  }

  if (!raw.startsWith(SORT_DESCENDING_PREFIX)) return {};

  const id = raw.slice(SORT_DESCENDING_PREFIX.length);
  const descending = validColumnIds.find((candidate) => candidate === id);
  return descending === undefined
    ? {}
    : { sortColumnId: descending, sortDirection: "desc" };
}

/**
 * Coerced whole, because the radix parser reads exponent notation as one
 * digit. Any positive integer; the read-side clamp bounds it.
 */
function parsePage<Id extends string>(
  raw: string | null,
): Partial<TableState<Id>> {
  if (raw === null) return {};

  const page = Number(raw);
  return Number.isInteger(page) && page > 0 ? { page } : {};
}

/** Only a size the table offers, since the select cannot show any other. */
function parsePageSize<Id extends string>(
  raw: string | null,
): Partial<TableState<Id>> {
  if (raw === null) return {};

  const pageSize = Number(raw);
  return PAGE_SIZE_OPTIONS.includes(pageSize) ? { pageSize } : {};
}

/** One key per hidden column, so no separator can collide with an id. */
function parseHidden<Id extends string>(
  raw: readonly string[],
  validColumnIds: readonly Id[],
): Partial<TableState<Id>> {
  const hiddenColumnIds = effectiveHiddenIds(validColumnIds, raw);
  return hiddenColumnIds.length === 0 ? {} : { hiddenColumnIds };
}

/** The first value opening with this bound's prefix, when it is a number. */
function parseBound(
  raw: readonly string[],
  prefix: "min." | "max.",
): number | undefined {
  const text = raw
    .find((value) => value.startsWith(prefix))
    ?.slice(prefix.length);
  // Number() reads a blank as zero.
  if (text === undefined || text.trim() === "") return undefined;

  const bound = Number(text);
  return Number.isFinite(bound) ? bound : undefined;
}

/** One key per value or bound, read only for the columns passed in. */
function parseFilters<Id extends string>(
  params: URLSearchParams,
  columns: readonly FilterableColumn<Id>[],
): Partial<TableState<Id>> {
  const read = columns.map(({ id, filter }): ColumnFilter<Id> => {
    const raw = params.getAll(FILTER_PREFIX + id);
    return filter?.type === "range"
      ? {
          columnId: id,
          type: "range",
          min: parseBound(raw, "min."),
          max: parseBound(raw, "max."),
        }
      : { columnId: id, type: "values", values: [...new Set(raw)] };
  });
  // Drops the empty lists, the boundless ranges and the unfiltered columns.
  const filters = activeFilters(columns, read);
  return filters.length === 0 ? {} : { filters };
}

/** Orders strings by code unit, so one hidden set or value list has one address. */
function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : Number(a > b);
}

/**
 * Reads whatever of the view state a query string carries. Total by
 * construction, since a value failing validation is left out, so no parameter
 * needs a fallback arm. The column ids arrive as an argument, and filters are
 * read only when the columns do too.
 */
export function parseTableState<Id extends string>(
  search: string,
  validColumnIds: readonly Id[],
  filterColumns: readonly FilterableColumn<NoInfer<Id>>[] = [],
): Partial<TableState<Id>> {
  // A repeated key reads as its first occurrence, except the hidden columns and
  // the filters.
  const params = new URLSearchParams(search);

  return {
    ...parseQuery<Id>(params.get(URL_KEYS.query)),
    ...parseSort(params.get(URL_KEYS.sort), validColumnIds),
    ...parsePage<Id>(params.get(URL_KEYS.page)),
    ...parsePageSize<Id>(params.get(URL_KEYS.size)),
    ...parseHidden(params.getAll(URL_KEYS.hidden), validColumnIds),
    ...parseFilters<Id>(params, filterColumns),
  };
}

/** Appends one pair per filter value or bound, in column order. */
function appendFilters<Id extends string>(
  next: URLSearchParams,
  filters: readonly ColumnFilter<Id>[],
): void {
  for (const filter of filters) {
    const key = FILTER_PREFIX + filter.columnId;
    if (filter.type === "values") {
      for (const value of [...new Set(filter.values)].sort(byCodeUnit)) {
        next.append(key, value);
      }
    } else {
      if (filter.min !== undefined) next.append(key, `min.${filter.min}`);
      if (filter.max !== undefined) next.append(key, `max.${filter.max}`);
    }
  }
}

/**
 * Whether a write replaces this key instead of carrying it through. Decided by
 * comparing key strings, never by looking the incoming key up in an object.
 */
function isOwned(key: string, ownsFilters: boolean): boolean {
  return (
    OWNED_KEYS.includes(key) || (ownsFilters && key.startsWith(FILTER_PREFIX))
  );
}

/**
 * Writes the view state back out, preserving every parameter it does not own
 * and shaped like the address bar's own query, so the write guard is a bare
 * comparison.
 */
export function serializeTableState<Id extends string>(
  state: TableState<Id>,
  search: string,
  filterColumns?: readonly FilterableColumn<NoInfer<Id>>[],
): string {
  const next = new URLSearchParams();

  // Trimmed on the way out too, so one view cannot have two addresses.
  const term = state.query.trim();
  if (term !== DEFAULT_TABLE_STATE.query) next.set(URL_KEYS.query, term);

  if (state.sortColumnId !== null) {
    const prefix = state.sortDirection === "desc" ? SORT_DESCENDING_PREFIX : "";
    next.set(URL_KEYS.sort, prefix + state.sortColumnId);
  }

  if (state.page !== DEFAULT_TABLE_STATE.page) {
    next.set(URL_KEYS.page, String(state.page));
  }

  if (state.pageSize !== DEFAULT_TABLE_STATE.pageSize) {
    next.set(URL_KEYS.size, String(state.pageSize));
  }

  for (const id of [...new Set(state.hiddenColumnIds)].sort(byCodeUnit)) {
    next.append(URL_KEYS.hidden, id);
  }

  appendFilters(next, activeFilters(filterColumns ?? [], state.filters));

  const ownsFilters = filterColumns !== undefined;
  for (const [key, value] of new URLSearchParams(search)) {
    if (!isOwned(key, ownsFilters)) next.append(key, value);
  }

  const query = next.toString();
  return query === "" ? "" : `?${query}`;
}
