import { useId } from "react";

import { useLocale } from "../../hooks/useLocale";
import styles from "./ServerControls.module.scss";

/** The waits the mock server can be asked for, in milliseconds. */
const DELAYS_MS = [0, 400, 1_000, 3_000];

/** What the mock server controls show and report. */
export interface ServerControlsProps {
  readonly delayMs: number;
  readonly onDelayChange: (delayMs: number) => void;
  readonly failPressed: boolean;
  /** A request is carrying the failure, so a press can do nothing. */
  readonly failHeld: boolean;
  readonly onFailPress: () => void;
  readonly retries: number;
  readonly canceled: number;
}

/** The mock server's delay, fail button and status line, above the table. */
export function ServerControls({
  delayMs,
  onDelayChange,
  failPressed,
  failHeld,
  onFailPress,
  retries,
  canceled,
}: ServerControlsProps) {
  const { catalog, tag } = useLocale();
  const headingId = useId();
  const delayId = useId();
  const { server } = catalog;

  return (
    <fieldset aria-labelledby={headingId} className={styles.controls}>
      <span id={headingId} className={styles.heading}>
        {server.controls}
      </span>
      <span className={styles.delay}>
        <label htmlFor={delayId}>{server.delay}</label>
        <select
          id={delayId}
          className={styles.select}
          value={delayMs}
          onChange={(event) => onDelayChange(Number(event.target.value))}
        >
          {DELAYS_MS.map((ms) => (
            <option key={ms} value={ms}>
              {server.delayOption(tag, ms)}
            </option>
          ))}
        </select>
      </span>
      {/* a11y: aria-disabled, not disabled, so focus stays on the button. */}
      <button
        type="button"
        className={styles.button}
        aria-pressed={failPressed}
        aria-disabled={failHeld || undefined}
        onClick={onFailPress}
      >
        {server.failNext}
      </button>
      {/* a11y: a live region, so retries are heard while the table only reads
          busy. Not the cancels, which slow typing would announce at every key. */}
      <output>{server.retries(tag, retries)}</output>
      <span>{server.canceled(tag, canceled)}</span>
    </fieldset>
  );
}
