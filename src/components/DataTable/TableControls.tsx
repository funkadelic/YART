import { useRef } from "react";
import type { Column } from "./column.js";
import {
  FilterChips,
  FilterFields,
  focusSummary,
  type FilterLabels,
  type PendingBounds,
} from "./ColumnFilters.js";
import { ColumnVisibility } from "./ColumnVisibility.js";
import { WidthFields, type ColumnWidthLabels } from "./ColumnWidthPanel.js";
import { Menu } from "./Menu.js";
import { SortFields } from "./SortPanel.js";
import type { ColumnFilter, ColumnSort } from "./tableState.js";
import type { SeveralSorts } from "./tableSorts.js";
import type { DrawnWidths } from "./useColumnWidths.js";
import styles from "./TableControls.module.scss";

interface TableControlsProps<T, Id extends string> {
  /** The rows the value lists are read from, before any filter. */
  readonly rows: readonly T[];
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
}

/**
 * The filter, sort and column menus in one row, and a row of chips while a
 * filter is on. Each is there only with its handler and its labels.
 */
export function TableControls<T, Id extends string>({
  rows,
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
}: TableControlsProps<T, Id>) {
  const controlsRef = useRef<HTMLDivElement>(null);
  const panels = useRef(new Set<PendingBounds>());

  const filtering =
    onFiltersChange &&
    filterLabels &&
    columns.some(({ filter }) => filter !== undefined)
      ? { change: onFiltersChange, labels: filterLabels }
      : undefined;
  const visibility =
    onHiddenColumnsChange && visibilityLabel !== undefined
      ? { change: onHiddenColumnsChange, label: visibilityLabel }
      : undefined;
  const columnsLabel = visibility?.label ?? widthLabels?.control;
  if (!filtering && !several && columnsLabel === undefined) return null;

  return (
    <div ref={controlsRef} className={styles.controls}>
      <div className={styles.menus}>
        {filtering ? (
          <Menu label={filtering.labels.panel} count={filters.length}>
            {() => (
              <FilterFields
                rows={rows}
                columns={columns}
                filters={filters}
                onFiltersChange={filtering.change}
                panels={panels}
                labels={filtering.labels}
              />
            )}
          </Menu>
        ) : null}
        {several ? (
          <Menu label={several.labels.control} count={sorts.length}>
            {(labelId) => (
              <SortFields
                columns={columns}
                sorts={sorts}
                onSortsChange={several.change}
                labels={several.labels}
                labelledBy={labelId}
              />
            )}
          </Menu>
        ) : null}
        {columnsLabel === undefined ? null : (
          <Menu label={columnsLabel}>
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
                {widthLabels ? (
                  <WidthFields
                    columns={visibleColumns}
                    widths={widths}
                    pinnedId={pinnedId}
                    rows={pageRows}
                    table={table}
                    labels={widthLabels}
                    // Beside the checkboxes, a heading of its own names it.
                    labelledBy={visibility ? undefined : labelId}
                  />
                ) : null}
              </>
            )}
          </Menu>
        )}
      </div>
      {filtering ? (
        <FilterChips
          columns={columns}
          filters={filters}
          onClear={(left) => {
            // The pressed chip goes away, so focus moves to the first menu.
            focusSummary(controlsRef.current);
            filtering.change(left);
          }}
          panels={panels}
          labels={filtering.labels}
        />
      ) : null}
    </div>
  );
}
