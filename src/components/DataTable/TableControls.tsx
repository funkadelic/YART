import { useRef, type ReactNode } from "react";
import type { Column } from "./column.js";
import {
  FilterChips,
  FilterFields,
  focusSummary,
  hasSection,
  type ColumnFilterValues,
  type FilterLabels,
  type PendingBounds,
} from "./ColumnFilters.js";
import { ColumnVisibility } from "./ColumnVisibility.js";
import { WidthFields, type ColumnWidthLabels } from "./ColumnWidthPanel.js";
import { ColumnsIcon, DownloadIcon, FilterIcon, SortIcon } from "../icons.js";
import { downloadCsv, rowsToCsv } from "./exportRows.js";
import { Menu } from "./Menu.js";
import { SortFields } from "./SortPanel.js";
import type { ColumnFilter, ColumnSort } from "./tableState.js";
import type { SeveralSorts } from "./tableSorts.js";
import type { DrawnWidths } from "./useColumnWidths.js";
import styles from "./TableControls.module.scss";

interface TableControlsProps<T, Id extends string> {
  /** The host's search box, which shares the row from the first render on. */
  readonly search: ReactNode;
  /** Whether the rows have arrived, which the menus wait for. */
  readonly ready: boolean;
  /** Every row, before any filter, or undefined when the table holds one page. */
  readonly rows: readonly T[] | undefined;
  /** The host's value lists. */
  readonly filterValues: readonly ColumnFilterValues<Id>[] | undefined;
  readonly columns: readonly Column<T, Id>[];
  /** The filters that apply, as activeFilters gives them. */
  readonly filters: readonly ColumnFilter<Id>[];
  readonly onFiltersChange:
    ((filters: readonly ColumnFilter<Id>[]) => void) | undefined;
  readonly filterLabels: FilterLabels | undefined;
  /** The sorts in effect, first sort first. */
  readonly sorts: readonly ColumnSort<Id>[];
  readonly several: SeveralSorts<Id> | undefined;
  readonly hiddenIds: readonly Id[];
  readonly onHiddenColumnsChange:
    ((hiddenColumnIds: readonly Id[]) => void) | undefined;
  readonly visibilityLabel: string | undefined;
  readonly visibleColumns: readonly Column<T, Id>[];
  readonly widths: DrawnWidths<Id>;
  readonly widthLabels: ColumnWidthLabels | undefined;
  readonly pinnedId: Id | undefined;
  /** The rows on screen, whose content sets how narrow a column can go. */
  readonly pageRows: readonly T[];
  /** The table being measured, null while none is mounted. */
  readonly table: HTMLTableElement | null;
  /** The download's file name, or undefined when the table has no download. */
  readonly exportFileName: string | undefined;
  readonly exportLabel: string | undefined;
  /** Every row a download holds, empty while there is nothing settled to save. */
  readonly exportableRows: readonly T[];
}

interface ColumnsMenuProps<T, Id extends string> extends Pick<
  TableControlsProps<T, Id>,
  | "columns"
  | "hiddenIds"
  | "visibleColumns"
  | "widths"
  | "pinnedId"
  | "pageRows"
  | "table"
> {
  /** The checkboxes' handler and label, or undefined without them. */
  readonly visibility:
    | {
        readonly change: (hiddenColumnIds: readonly Id[]) => void;
        readonly labels: string;
      }
    | undefined;
  /** The sliders' labels, or undefined without them. */
  readonly sliders: ColumnWidthLabels | undefined;
}

/** The checkboxes and the sliders in one menu, named by the first there is. */
function ColumnsMenu<T, Id extends string>({
  columns,
  hiddenIds,
  visibility,
  visibleColumns,
  widths,
  sliders,
  pinnedId,
  pageRows,
  table,
}: ColumnsMenuProps<T, Id>) {
  const label = visibility?.labels ?? sliders?.control;
  if (label === undefined) return null;

  return (
    <Menu icon={ColumnsIcon} label={label}>
      {(labelId) => (
        <>
          {visibility ? (
            <ColumnVisibility
              columns={columns}
              hiddenIds={hiddenIds}
              onHiddenColumnsChange={visibility.change}
              labelledBy={labelId}
            />
          ) : null}
          {sliders ? (
            <WidthFields
              columns={visibleColumns}
              widths={widths}
              pinnedId={pinnedId}
              rows={pageRows}
              table={table}
              labels={sliders}
              // Beside the checkboxes, a heading of its own names it.
              labelledBy={visibility ? undefined : labelId}
            />
          ) : null}
        </>
      )}
    </Menu>
  );
}

/**
 * Saves the rows as CSV. An icon alone, which leaves the menus their room.
 *
 * a11y: with nothing to save it is aria-disabled, which keeps it focusable.
 */
function ExportButton<T, Id extends string>({
  fileName,
  label,
  rows,
  columns,
}: {
  readonly fileName: string;
  readonly label: string;
  readonly rows: readonly T[];
  readonly columns: readonly Column<T, Id>[];
}) {
  const nothing =
    rows.length === 0 || !columns.some(({ exportValue }) => exportValue);
  return (
    <button
      type="button"
      className={styles.export}
      aria-label={label}
      title={label}
      aria-disabled={nothing}
      onClick={() => {
        if (!nothing) downloadCsv(fileName, rowsToCsv(rows, columns));
      }}
    >
      <DownloadIcon className={styles.icon} />
    </button>
  );
}

/** A control's handler beside its labels, once the rows are in and both are given. */
function control<Change, Labels>(
  ready: boolean,
  change: Change | undefined,
  labels: Labels | undefined,
) {
  if (!ready || !change || labels === undefined) return undefined;
  return { change, labels };
}

/**
 * The search box, the filter, sort and column menus and the download in one row,
 * and a row of chips while a filter is on. Each needs its handler and its labels.
 */
export function TableControls<T, Id extends string>({
  search,
  ready,
  rows,
  filterValues,
  columns,
  filters,
  onFiltersChange,
  filterLabels,
  sorts,
  several,
  hiddenIds,
  onHiddenColumnsChange,
  visibilityLabel,
  visibleColumns,
  widths,
  widthLabels,
  pinnedId,
  pageRows,
  table,
  exportFileName,
  exportLabel,
  exportableRows,
}: TableControlsProps<T, Id>) {
  const controlsRef = useRef<HTMLDivElement>(null);
  const panels = useRef(new Set<PendingBounds>());

  const clearable = control(ready, onFiltersChange, filterLabels);
  const filtering = columns.some((column) =>
    hasSection(column, rows, filterValues),
  )
    ? clearable
    : undefined;
  // Apart from the menu, so a filter on a column with no list can be cleared.
  const chips = filters.length > 0 ? clearable : undefined;
  const visibility = control(ready, onHiddenColumnsChange, visibilityLabel);
  const sorting = ready ? several : undefined;
  const sliders = ready ? widthLabels : undefined;
  const download = control(ready, exportFileName, exportLabel);
  const menus = filtering || sorting || visibility || sliders || download;
  if (!menus && !search && !chips) return null;

  return (
    <div ref={controlsRef} className={styles.controls}>
      <div className={styles.row}>
        {search ? <div className={styles.search}>{search}</div> : null}
        {menus ? (
          <div className={styles.menus}>
            {filtering ? (
              <Menu
                icon={FilterIcon}
                label={filtering.labels.panel}
                count={filters.length}
              >
                {() => (
                  <FilterFields
                    rows={rows}
                    filterValues={filterValues}
                    columns={columns}
                    filters={filters}
                    onFiltersChange={filtering.change}
                    panels={panels}
                    labels={filtering.labels}
                  />
                )}
              </Menu>
            ) : null}
            {sorting ? (
              <Menu
                icon={SortIcon}
                label={sorting.labels.control}
                count={sorts.length}
              >
                {(labelId) => (
                  <SortFields
                    columns={columns}
                    sorts={sorts}
                    onSortsChange={sorting.change}
                    labels={sorting.labels}
                    labelledBy={labelId}
                  />
                )}
              </Menu>
            ) : null}
            <ColumnsMenu
              columns={columns}
              hiddenIds={hiddenIds}
              visibility={visibility}
              visibleColumns={visibleColumns}
              widths={widths}
              sliders={sliders}
              pinnedId={pinnedId}
              pageRows={pageRows}
              table={table}
            />
            {download ? (
              <ExportButton
                fileName={download.change}
                label={download.labels}
                rows={exportableRows}
                columns={visibleColumns}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {chips ? (
        <FilterChips
          columns={columns}
          filters={filters}
          onClear={(left) => {
            // The pressed chip goes away, so focus moves to a menu or the search.
            focusSummary(controlsRef.current!);
            chips.change(left);
          }}
          panels={panels}
          labels={chips.labels}
        />
      ) : null}
    </div>
  );
}
