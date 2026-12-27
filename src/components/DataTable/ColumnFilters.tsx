import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { Column } from "./column.js";
import { activeFilters, distinctValues } from "./filterRows.js";
import type { ColumnFilter } from "./tableState.js";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback.js";
import { ChevronDownIcon, CloseIcon } from "../icons.js";
import styles from "./TableControls.module.scss";

/** The strings of the filter controls. */
export interface FilterLabels {
  /** Names the menu that holds every column's filter. */
  readonly panel: string;
  /** Names the disclosure that filters one column. */
  readonly control: (columnLabel: string) => string;
  /** Names the box that narrows a long list of values. */
  readonly find: string;
  /** Stands for the empty value, which its cell shows as nothing. */
  readonly blank: string;
  /** Says which values are chosen, as the text of the button that clears them. */
  readonly values: (columnLabel: string, values: readonly string[]) => string;
  /** Says which bounds are set, at least one, as the text of the same button. */
  readonly range: (
    columnLabel: string,
    min: number | undefined,
    max: number | undefined,
  ) => string;
  /** Names the button that clears a column's values, containing their text. */
  readonly clearValues: (
    columnLabel: string,
    values: readonly string[],
  ) => string;
  /** Names the button that clears a column's bounds, containing their text. */
  readonly clearRange: (
    columnLabel: string,
    min: number | undefined,
    max: number | undefined,
  ) => string;
  /** Names the box holding a range's lower bound. */
  readonly minimum: string;
  /** Names the box holding its upper bound. */
  readonly maximum: string;
  /** Names the button that clears every filter. */
  readonly clearAll: string;
}

/**
 * The values a column's filter offers, shown in this order. The empty string
 * stands for a blank.
 */
export interface ColumnFilterValues<Id extends string = string> {
  readonly columnId: Id;
  readonly values: readonly string[];
}

/** The longest list shown without a box to narrow it. */
const UNNARROWED_VALUES = 10;

/** How long typing a bound has to pause before it applies, as search does. */
const BOUND_DEBOUNCE_MS = 150;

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

/** The host's list for a column, or undefined without one. */
function hostList<Id extends string>(
  filterValues: readonly ColumnFilterValues<Id>[] | undefined,
  columnId: Id,
): readonly string[] | undefined {
  return filterValues?.find((entry) => entry.columnId === columnId)?.values;
}

/**
 * Whether a column has a filter section: a range, a host's list, or rows to read
 * one from. No length counts, since a search can leave no rows.
 */
export function hasSection<T, Id extends string>(
  column: Column<T, Id>,
  rows: readonly T[] | undefined,
  filterValues: readonly ColumnFilterValues<Id>[] | undefined,
): boolean {
  if (column.filter === undefined) return false;
  return (
    !listsValues(column) ||
    rows !== undefined ||
    hostList(filterValues, column.id) !== undefined
  );
}

/**
 * Focuses the first disclosure inside, or without one the first box, before a
 * pressed control removes itself.
 */
export function focusSummary(scope: Element): void {
  const target = scope.querySelector("summary") ?? scope.querySelector("input");
  target?.focus();
}

interface DisclosureProps {
  readonly label: string;
  /** The panel, given the id of the summary that names it. */
  readonly children: (summaryId: string) => ReactNode;
}

/** One column's native disclosure, whose fields mount only while it is open. */
function Disclosure({ label, children }: DisclosureProps) {
  const summaryId = useId();
  const [open, setOpen] = useState(false);

  return (
    <details
      className={styles.section}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary id={summaryId} className={styles.sectionSummary}>
        {label}
        <ChevronDownIcon className={styles.icon} />
      </summary>
      {open ? children(summaryId) : null}
    </details>
  );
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
    <fieldset className={styles.fields} aria-labelledby={labelledBy}>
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
                  focusSummary(event.target.closest("details")!);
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
  /** Every row, or undefined when the table holds one page. */
  readonly rows: readonly T[] | undefined;
  /** The host's list, which comes before the values in the rows. */
  readonly listed: readonly string[] | undefined;
  readonly column: ValuesColumn<T, Id>;
  readonly chosen: readonly string[];
  readonly onChange: (values: readonly string[]) => void;
  readonly labels: FilterLabels;
}

/** A disclosure over one column's values. */
function ValuesDisclosure<T, Id extends string>({
  rows,
  listed,
  column,
  chosen,
  onChange,
  labels,
}: ValuesDisclosureProps<T, Id>) {
  const { read } = column.filter;

  // Read on the first opening and kept while the list and the rows are the same.
  const getValues = useMemo(() => {
    let values: readonly string[] | undefined;
    // hasSection lets a column with no list through only when there are rows.
    return () =>
      (values ??= listed
        ? [...new Set(listed)]
        : distinctValues(rows!, column, read));
  }, [listed, rows, column, read]);

  return (
    <Disclosure label={labels.control(column.label)}>
      {(summaryId) => (
        <ValueList
          getValues={getValues}
          chosen={chosen}
          onChange={onChange}
          labelledBy={summaryId}
          labels={labels}
        />
      )}
    </Disclosure>
  );
}

/** The two ends of a range, either of them unset. */
interface Bounds {
  readonly min: number | undefined;
  readonly max: number | undefined;
}

/** A box's number. A partial entry reads as empty, which means no bound. */
function readBound(box: HTMLInputElement): number | undefined {
  return box.value === "" ? undefined : Number(box.value);
}

/** Writes bounds into the two boxes. */
function writeBounds(
  minBox: HTMLInputElement,
  maxBox: HTMLInputElement,
  { min, max }: Bounds,
): void {
  minBox.value = String(min ?? "");
  maxBox.value = String(max ?? "");
}

/** What a clear button does to a bound that has not applied yet. */
export interface PendingBounds {
  /** Keeps it from applying until the pointer is released. */
  readonly hold: () => void;
  /** Puts back the bounds that apply. */
  readonly drop: () => void;
}

/** One entry per open range panel. */
type Panels = RefObject<Set<PendingBounds>>;

/** Holds whatever is pending in any open range panel. */
function holdPending(panels: Panels): void {
  panels.current.forEach(({ hold }) => hold());
}

/** Drops whatever is pending in any open range panel. */
function dropPending(panels: Panels): void {
  panels.current.forEach(({ drop }) => drop());
}

/** What ends a press. A context menu can swallow the pointerup. */
const RELEASES = ["pointerup", "pointercancel", "contextmenu"] as const;

interface RangeFieldsProps extends Bounds {
  readonly onChange: (bounds: Bounds) => void;
  readonly labelledBy: string;
  readonly labels: FilterLabels;
  readonly panels: Panels;
}

/**
 * A minimum and a maximum box, applied together once typing pauses, or as the
 * panel closes.
 */
function RangeFields({
  min,
  max,
  onChange,
  labelledBy,
  labels,
  panels,
}: RangeFieldsProps) {
  const minRef = useRef<HTMLInputElement>(null);
  const maxRef = useRef<HTMLInputElement>(null);
  // Seeded once, so a render never rewrites a box the reader is typing in.
  const [seed] = useState<Bounds>(() => ({ min, max }));
  // The bounds last reported or received.
  const known = useRef(seed);

  const commit = () => {
    const next = {
      min: readBound(minRef.current!),
      max: readBound(maxRef.current!),
    };
    if (next.min === known.current.min && next.max === known.current.max)
      return;
    known.current = next;
    onChange(next);
  };
  const { schedule, cancel } = useDebouncedCallback(commit, BOUND_DEBOUNCE_MS);

  // A layout cleanup, because the boxes are still attached when it runs. Not on
  // blur: a render between mousedown and mouseup can move the pressed button.
  const commitOnClose = useEffectEvent(commit);
  useLayoutEffect(() => () => commitOnClose(), []);

  // A traversal or a clear leaves the view a pending bound was typed for.
  useEffect(() => {
    let held = false;
    const hold = () => {
      held = true;
      cancel();
    };
    const drop = () => {
      cancel();
      writeBounds(minRef.current!, maxRef.current!, known.current);
    };
    // Starts the pause over, so the click that may follow can still drop it.
    const release = () => {
      if (held) schedule();
      held = false;
    };
    const open = panels.current;
    const pending = { hold, drop };
    open.add(pending);
    window.addEventListener("popstate", drop);
    // Capture, so a host that stops propagation cannot strand a held bound.
    RELEASES.forEach((type) => window.addEventListener(type, release, true));
    return () => {
      open.delete(pending);
      window.removeEventListener("popstate", drop);
      RELEASES.forEach((type) =>
        window.removeEventListener(type, release, true),
      );
    };
  }, [cancel, schedule, panels]);

  // Rewrites the boxes only for bounds that came from outside. Comparing with
  // their text would drop a key typed between a commit and its render.
  useEffect(() => {
    if (min === known.current.min && max === known.current.max) return;
    known.current = { min, max };
    writeBounds(minRef.current!, maxRef.current!, known.current);
  }, [min, max]);

  // Keyed by end and not by label, so a language switch keeps the boxes.
  const fields = [
    { end: "min", ref: minRef, label: labels.minimum, initial: seed.min },
    { end: "max", ref: maxRef, label: labels.maximum, initial: seed.max },
  ];

  return (
    <fieldset className={styles.fields} aria-labelledby={labelledBy}>
      <div className={styles.bounds}>
        {fields.map(({ end, ref, label, initial }) => (
          <label key={end} className={styles.bound}>
            {label}
            <input
              ref={ref}
              type="number"
              step="any"
              className={styles.field}
              defaultValue={initial}
              onChange={() => schedule()}
              // A focused number box otherwise steps on a wheel turn.
              onWheel={(event) => event.currentTarget.blur()}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A filter as its chip shows it, and the sentence that names the chip. */
function chipLabels<Id extends string>(
  labels: FilterLabels,
  columnLabel: string,
  filter: ColumnFilter<Id>,
): { readonly text: string; readonly name: string } {
  if (filter.type === "range") {
    const { min, max } = filter;
    return {
      text: labels.range(columnLabel, min, max),
      name: labels.clearRange(columnLabel, min, max),
    };
  }
  const values = filter.values.map((value) =>
    value === "" ? labels.blank : value,
  );
  return {
    text: labels.values(columnLabel, values),
    name: labels.clearValues(columnLabel, values),
  };
}

interface FilterFieldsProps<T, Id extends string> {
  /** Every row, or undefined when the table holds one page. */
  readonly rows: readonly T[] | undefined;
  readonly filterValues: readonly ColumnFilterValues<Id>[] | undefined;
  readonly columns: readonly Column<T, Id>[];
  /** The filters that apply, as activeFilters gives them. */
  readonly filters: readonly ColumnFilter<Id>[];
  readonly onFiltersChange: (filters: readonly ColumnFilter<Id>[]) => void;
  readonly panels: Panels;
  readonly labels: FilterLabels;
}

/**
 * One disclosure per column with a filter section, hidden columns included, so
 * nobody tabs through one column's values to reach the next.
 */
export function FilterFields<T, Id extends string>({
  rows,
  filterValues,
  columns,
  filters,
  onFiltersChange,
  panels,
  labels,
}: FilterFieldsProps<T, Id>) {
  /** Replaces one column's filter with one that may be empty. */
  const replace = (next: ColumnFilter<Id>) =>
    onFiltersChange(
      activeFilters(columns, [
        ...filters.filter(({ columnId }) => columnId !== next.columnId),
        next,
      ]),
    );

  return columns.map((column) => {
    if (!hasSection(column, rows, filterValues)) return null;
    const { id: columnId } = column;
    const filter = filters.find((one) => one.columnId === columnId);
    if (listsValues(column)) {
      return (
        <ValuesDisclosure
          key={columnId}
          rows={rows}
          listed={hostList(filterValues, columnId)}
          column={column}
          chosen={filter?.type === "values" ? filter.values : []}
          onChange={(values) => replace({ columnId, type: "values", values })}
          labels={labels}
        />
      );
    }
    const bounds = filter?.type === "range" ? filter : undefined;
    return (
      <Disclosure key={columnId} label={labels.control(column.label)}>
        {(summaryId) => (
          <RangeFields
            min={bounds?.min}
            max={bounds?.max}
            onChange={(next) => replace({ columnId, type: "range", ...next })}
            labelledBy={summaryId}
            labels={labels}
            panels={panels}
          />
        )}
      </Disclosure>
    );
  });
}

interface FilterChipsProps<T, Id extends string> extends Pick<
  FilterFieldsProps<T, Id>,
  "columns" | "filters" | "panels" | "labels"
> {
  /** Takes the filters left once a button is pressed. */
  readonly onClear: (filters: readonly ColumnFilter<Id>[]) => void;
}

/** One button per filter that is on, and one for all of them from two on. */
export function FilterChips<T, Id extends string>({
  columns,
  filters,
  onClear,
  panels,
  labels,
}: FilterChipsProps<T, Id>) {
  /** What every button here does, given the filters it leaves. */
  const clears = (left: readonly ColumnFilter<Id>[]) => ({
    // Held through the press, so no pending bound moves the button.
    onPointerDown: () => holdPending(panels),
    onClick: () => {
      dropPending(panels);
      onClear(left);
    },
  });

  return (
    <div className={styles.chips}>
      {filters.map((filter) => {
        // Active filters are all on known columns.
        const column = columns.find(({ id }) => id === filter.columnId)!;
        const { text, name } = chipLabels(labels, column.label, filter);
        return (
          <button
            key={column.id}
            type="button"
            className={styles.chip}
            aria-label={name}
            {...clears(filters.filter((other) => other !== filter))}
          >
            <span className={styles.chipText}>{text}</span>
            <CloseIcon className={styles.icon} />
          </button>
        );
      })}
      {filters.length > 1 ? (
        <button type="button" className={styles.clearAll} {...clears([])}>
          {labels.clearAll}
        </button>
      ) : null}
    </div>
  );
}
