import { useId, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Column } from "./column.js";
import { activeFilters, distinctValues } from "./filterRows.js";
import type { ColumnFilter } from "./tableState.js";
import styles from "./ColumnFilters.module.scss";

/** The strings of the filter controls. */
export interface FilterLabels {
  /** Names the disclosure that filters one column. */
  readonly control: (columnLabel: string) => string;
  /** Names the box that narrows a long list of values. */
  readonly find: string;
  /** Stands for the empty value, which its cell shows as nothing. */
  readonly blank: string;
  /** Says which values are chosen, on the button that clears them. */
  readonly clearValues: (
    columnLabel: string,
    values: readonly string[],
  ) => string;
  /** Says which bounds are set, at least one, on the button that clears them. */
  readonly clearRange: (
    columnLabel: string,
    min: number | undefined,
    max: number | undefined,
  ) => string;
  /** Names the button that clears every filter. */
  readonly clearAll: string;
}

/** The longest list shown without a box to narrow it. */
const UNNARROWED_VALUES = 10;

/** A column that filters by a list of its values. */
type ValuesColumn<T, Id extends string> = Column<T, Id> & {
  readonly filter: { readonly type: "values" };
};

/** Narrows a column to one that lists values. */
function listsValues<T, Id extends string>(
  column: Column<T, Id>,
): column is ValuesColumn<T, Id> {
  return column.filter?.type === "values";
}

/** Focuses the first disclosure inside, before a pressed control removes itself. */
function focusSummary(scope: Element | null | undefined): boolean {
  const summary = scope?.querySelector("summary");
  summary?.focus();
  return Boolean(summary);
}

interface ValueListProps {
  readonly getValues: () => readonly string[];
  readonly chosen: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
  readonly labelledBy: string;
  readonly labels: FilterLabels;
}

/** One checkbox per value, narrowed by a term once the list is long. */
function ValueList({
  getValues,
  chosen,
  onChange,
  labelledBy,
  labels,
}: ValueListProps) {
  const [term, setTerm] = useState("");
  const values = getValues();
  const chosenSet = new Set(chosen);
  const held = new Set(values);

  // A chosen value the rows no longer hold comes first, so it can be unchecked.
  const all = [...chosen.filter((value) => !held.has(value)), ...values];
  const narrows = all.length > UNNARROWED_VALUES;
  const needle = narrows ? term.toLowerCase() : "";
  const text = (value: string) => (value === "" ? labels.blank : value);
  const shown = all.filter((value) =>
    text(value).toLowerCase().includes(needle),
  );

  return (
    <fieldset className={styles.panel} aria-labelledby={labelledBy}>
      {narrows ? (
        <input
          type="search"
          className={styles.field}
          aria-label={labels.find}
          placeholder={labels.find}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
      ) : null}
      <div className={styles.list}>
        {shown.map((value) => (
          <label key={value} className={styles.option}>
            <input
              type="checkbox"
              checked={chosenSet.has(value)}
              onChange={(event) => {
                if (event.target.checked) return onChange([...chosen, value]);
                // This box goes with a value the rows no longer hold.
                if (!held.has(value)) {
                  focusSummary(event.target.closest("details"));
                }
                onChange(chosen.filter((other) => other !== value));
              }}
            />
            {text(value)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface ValuesDisclosureProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly column: ValuesColumn<T, Id>;
  readonly chosen: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
  readonly labels: FilterLabels;
}

/** A disclosure over one column's values, whose list mounts only while open. */
function ValuesDisclosure<T, Id extends string>({
  rows,
  column,
  chosen,
  onChange,
  labels,
}: ValuesDisclosureProps<T, Id>) {
  const summaryId = useId();
  const [open, setOpen] = useState(false);
  const { read } = column.filter;

  // Read on the first opening and kept for as long as these rows are.
  const getValues = useMemo(() => {
    let values: readonly string[] | undefined;
    return () => (values ??= distinctValues(rows, column, read));
  }, [rows, column, read]);

  return (
    <details
      className={styles.control}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary id={summaryId} className={styles.summary}>
        {labels.control(column.label)}
      </summary>
      {open ? (
        <ValueList
          getValues={getValues}
          chosen={chosen}
          onChange={onChange}
          labelledBy={summaryId}
          labels={labels}
        />
      ) : null}
    </details>
  );
}

/** What the button that clears one column's filter says. */
function clearLabel<Id extends string>(
  labels: FilterLabels,
  columnLabel: string,
  filter: ColumnFilter<Id>,
): string {
  if (filter.type === "range") {
    return labels.clearRange(columnLabel, filter.min, filter.max);
  }
  const values = filter.values.map((value) =>
    value === "" ? labels.blank : value,
  );
  return labels.clearValues(columnLabel, values);
}

interface ColumnFiltersProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly columns: readonly Column<T, Id>[];
  /** The filters that apply, as activeFilters gives them. */
  readonly filters: readonly ColumnFilter<Id>[];
  readonly onFiltersChange: (filters: readonly ColumnFilter<Id>[]) => void;
  readonly labels: FilterLabels;
}

/**
 * One disclosure per column that declares a filter, hidden columns included,
 * each followed by a button that says what is on and clears it.
 */
export function ColumnFilters<T, Id extends string>({
  rows,
  columns,
  filters,
  onFiltersChange,
  labels,
}: ColumnFiltersProps<T, Id>) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const filterable = columns.filter((column) => column.filter !== undefined);
  if (filterable.length === 0) return null;

  /** Reports the whole next list, never with an empty filter in it. */
  const report = (next: readonly ColumnFilter<Id>[]) =>
    onFiltersChange(activeFilters(columns, next));
  const without = (columnId: Id) =>
    filters.filter((filter) => filter.columnId !== columnId);

  /** Clears one column, or all, after moving focus off the pressed button. */
  const clear = (
    event: MouseEvent<HTMLButtonElement>,
    next: readonly ColumnFilter<Id>[],
  ) => {
    if (!focusSummary(event.currentTarget.closest(`.${styles.part}`))) {
      focusSummary(wrapperRef.current);
    }
    report(next);
  };

  return (
    <div ref={wrapperRef} className={styles.filters}>
      {filterable.map((column) => {
        const filter = filters.find(({ columnId }) => columnId === column.id);
        return (
          <div key={column.id} className={styles.part}>
            {listsValues(column) ? (
              <ValuesDisclosure
                rows={rows}
                column={column}
                chosen={filter?.type === "values" ? filter.values : []}
                onChange={(values) =>
                  report([
                    ...without(column.id),
                    { columnId: column.id, type: "values", values },
                  ])
                }
                labels={labels}
              />
            ) : null}
            {filter ? (
              <button
                type="button"
                className={styles.clear}
                onClick={(event) => clear(event, without(column.id))}
              >
                {clearLabel(labels, column.label, filter)}
              </button>
            ) : null}
          </div>
        );
      })}
      {filters.length > 1 ? (
        <button
          type="button"
          className={styles.clear}
          onClick={(event) => clear(event, [])}
        >
          {labels.clearAll}
        </button>
      ) : null}
    </div>
  );
}
