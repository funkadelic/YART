import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { Column } from "./column.js";
import { activeFilters, distinctValues } from "./filterRows.js";
import type { ColumnFilter } from "./tableState.js";
import { useDebouncedCallback } from "../../hooks/useDebouncedCallback.js";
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
  /** Names the box holding a range's lower bound. */
  readonly minimum: string;
  /** Names the box holding its upper bound. */
  readonly maximum: string;
  /** Names the button that clears every filter. */
  readonly clearAll: string;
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

/** Focuses the first disclosure inside, before a pressed control removes itself. */
function focusSummary(scope: Element | null): void {
  scope?.querySelector("summary")?.focus();
}

interface DisclosureProps {
  readonly label: string;
  /** The panel, given the id of the summary that names it. */
  readonly children: (summaryId: string) => ReactNode;
}

/** A native disclosure whose panel mounts only while it is open. */
export function Disclosure({ label, children }: DisclosureProps) {
  const summaryId = useId();
  const [open, setOpen] = useState(false);

  return (
    <details
      className={styles.control}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary id={summaryId} className={styles.summary}>
        {label}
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

/** A disclosure over one column's values. */
function ValuesDisclosure<T, Id extends string>({
  rows,
  column,
  chosen,
  onChange,
  labels,
}: ValuesDisclosureProps<T, Id>) {
  const { read } = column.filter;

  // Read on the first opening and kept for as long as these rows are.
  const getValues = useMemo(() => {
    let values: readonly string[] | undefined;
    return () => (values ??= distinctValues(rows, column, read));
  }, [rows, column, read]);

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
interface PendingBounds {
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
    <fieldset className={styles.panel} aria-labelledby={labelledBy}>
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

/** The clear button's text for one column's filter. */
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

interface FilterPartProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly column: Column<T, Id>;
  readonly filter: ColumnFilter<Id> | undefined;
  /** Replaces this column's filter with one that may be empty. */
  readonly onChange: (filter: ColumnFilter<Id>) => void;
  readonly onClear: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly panels: Panels;
  readonly labels: FilterLabels;
}

/** One column's disclosure, and its clear button while the filter is on. */
function FilterPart<T, Id extends string>({
  rows,
  column,
  filter,
  onChange,
  onClear,
  panels,
  labels,
}: FilterPartProps<T, Id>) {
  const bounds = filter?.type === "range" ? filter : undefined;

  return (
    <div className={styles.part}>
      {listsValues(column) ? (
        <ValuesDisclosure
          rows={rows}
          column={column}
          chosen={filter?.type === "values" ? filter.values : []}
          onChange={(values) =>
            onChange({ columnId: column.id, type: "values", values })
          }
          labels={labels}
        />
      ) : (
        <Disclosure label={labels.control(column.label)}>
          {(summaryId) => (
            <RangeFields
              min={bounds?.min}
              max={bounds?.max}
              onChange={(next) =>
                onChange({ columnId: column.id, type: "range", ...next })
              }
              labelledBy={summaryId}
              labels={labels}
              panels={panels}
            />
          )}
        </Disclosure>
      )}
      {filter ? (
        <button
          type="button"
          className={styles.clear}
          // Held through the press, so no pending bound moves the button.
          onPointerDown={() => holdPending(panels)}
          onClick={onClear}
        >
          {clearLabel(labels, column.label, filter)}
        </button>
      ) : null}
    </div>
  );
}

interface ColumnFiltersProps<T, Id extends string> {
  readonly rows: readonly T[];
  readonly columns: readonly Column<T, Id>[];
  /** The filters that apply, as activeFilters gives them. */
  readonly filters: readonly ColumnFilter<Id>[];
  readonly onFiltersChange:
    ((filters: readonly ColumnFilter<Id>[]) => void) | undefined;
  readonly datasetReady: boolean;
  readonly labels: FilterLabels | undefined;
}

/**
 * One disclosure per column that declares a filter, hidden columns included,
 * each followed by a button that says what is on and clears it. Nothing until
 * the rows have arrived and both the handler and the labels are there.
 */
export function ColumnFilters<T, Id extends string>({
  rows,
  columns,
  filters,
  onFiltersChange,
  datasetReady,
  labels,
}: ColumnFiltersProps<T, Id>) {
  const panels = useRef(new Set<PendingBounds>());
  const filterable = columns.filter((column) => column.filter !== undefined);
  if (!datasetReady || !onFiltersChange || !labels || filterable.length === 0) {
    return null;
  }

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
    dropPending(panels);
    // The button's parent is its column's part, or the whole row for all.
    focusSummary(event.currentTarget.parentElement);
    report(next);
  };

  return (
    <div className={styles.filters}>
      {filterable.map((column) => (
        <FilterPart
          key={column.id}
          rows={rows}
          column={column}
          filter={filters.find(({ columnId }) => columnId === column.id)}
          onChange={(filter) => report([...without(column.id), filter])}
          onClear={(event) => clear(event, without(column.id))}
          panels={panels}
          labels={labels}
        />
      ))}
      {filters.length > 1 ? (
        <button
          type="button"
          className={styles.clear}
          onPointerDown={() => holdPending(panels)}
          onClick={(event) => clear(event, [])}
        >
          {labels.clearAll}
        </button>
      ) : null}
    </div>
  );
}
