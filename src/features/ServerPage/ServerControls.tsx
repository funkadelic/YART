import { useId } from "react";

import { useLocale } from "../../hooks/useLocale";
import styles from "./ServerControls.module.scss";

/** What the mock server controls show and report. */
export interface ServerControlsProps {
  readonly failPressed: boolean;
  /** A request is carrying the failure, so a press can do nothing. */
  readonly failHeld: boolean;
  readonly onFailPress: () => void;
  readonly retries: number;
  readonly canceled: number;
}

/** The mock server's button and status line, above the table. */
export function ServerControls({
  failPressed,
  failHeld,
  onFailPress,
  retries,
  canceled,
}: ServerControlsProps) {
  const { catalog, tag } = useLocale();
  const headingId = useId();
  const { server } = catalog;

  return (
    <div role="group" aria-labelledby={headingId} className={styles.controls}>
      <span id={headingId} className={styles.heading}>
        {server.controls}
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
      {/* a11y: says retries are going on while the table only reads busy. */}
      <p role="status" className={styles.status}>
        {server.status(tag, retries, canceled)}
      </p>
    </div>
  );
}
