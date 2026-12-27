import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "../icons.js";
import styles from "./TableControls.module.scss";

/** What a tap always sends a click to. */
const CLICKABLE = "a, button, input, label, select, summary, textarea";

/**
 * Closes an open menu on Escape, and on a click or a keyboard focus outside it.
 * Its panel unmounts a task later, so the handler for the same click runs first.
 */
function closeFromOutside(menu: HTMLDetailsElement): () => void {
  const listeners = new AbortController();
  // Capture, so a host that stops propagation cannot keep the menu open.
  const options = { capture: true, signal: listeners.signal };
  // Whether the last press started or ended inside.
  let pressedInside = false;
  // Focus moved by a press, which closes nothing until its click.
  let pressing = false;

  /** By path, which still names the menu when it sits in a shadow root. */
  const isInside = (event: Event) => event.composedPath().includes(menu);

  window.addEventListener(
    "pointerdown",
    (event) => {
      pressing = true;
      pressedInside = isInside(event);
    },
    options,
  );
  window.addEventListener(
    "pointerup",
    (event) => {
      pressing = false;
      pressedInside ||= isInside(event);
      // Safari on iOS sends no click for a tap on plain content. A scroll ends
      // in a pointercancel, so it never gets here.
      if (
        event.pointerType === "touch" &&
        !pressedInside &&
        !(event.target as Element).closest(CLICKABLE)
      ) {
        menu.open = false;
      }
    },
    options,
  );
  window.addEventListener(
    "click",
    (event) => {
      if (!pressedInside && !isInside(event)) menu.open = false;
      pressedInside = false;
    },
    options,
  );
  window.addEventListener(
    "focusin",
    (event) => {
      if (pressing || isInside(event)) return;
      if ((event.target as Element).matches(":focus-visible")) {
        menu.open = false;
      }
    },
    options,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      // A context menu can swallow the pointerup.
      pressing = false;
      // An Escape that ends an input method's composition is not for the menu.
      if (event.key !== "Escape" || event.isComposing) return;
      // Keeps a host's dialog open around it.
      event.preventDefault();
      menu.open = false;
      menu.querySelector("summary")!.focus();
    },
    options,
  );

  return () => listeners.abort();
}

interface MenuProps {
  readonly label: string;
  /** How many of what it holds are on. Zero shows nothing. */
  readonly count?: number;
  /** The panel, given the id of the label that names it. */
  readonly children: (labelId: string) => ReactNode;
}

/** A native disclosure whose panel opens over the table, mounted while open. */
export function Menu({ label, count = 0, children }: MenuProps) {
  const labelId = useId();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) return closeFromOutside(menuRef.current!);
  }, [open]);

  return (
    <details
      ref={menuRef}
      className={styles.menu}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className={styles.menuSummary}>
        <span id={labelId}>{label}</span>
        {count > 0 ? <span className={styles.count}>{count}</span> : null}
        <ChevronDownIcon className={styles.icon} />
      </summary>
      {open ? <div className={styles.panel}>{children(labelId)}</div> : null}
    </details>
  );
}
