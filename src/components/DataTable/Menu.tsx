import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { ChevronDownIcon } from "../icons.js";
import styles from "./TableControls.module.scss";

/** What a tap always sends a click to, which a disabled control is not. */
const CLICKABLE =
  "a, label, summary, :is(button, input, select, textarea):enabled";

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
  /** What the event hit, which a shadow root hides from `target`. */
  const hit = (event: Event) => event.composedPath()[0] as Element;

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
        !hit(event).closest(CLICKABLE)
      ) {
        menu.open = false;
      }
    },
    options,
  );
  window.addEventListener("pointercancel", () => (pressing = false), options);
  window.addEventListener(
    "click",
    (event) => {
      if (!pressedInside && !isInside(event)) menu.open = false;
      pressedInside = false;
    },
    options,
  );
  const closeOnFocus = (event: Event) => {
    if (pressing || isInside(event)) return;
    if (hit(event).matches(":focus-visible")) menu.open = false;
  };
  window.addEventListener("focusin", closeOnFocus, options);
  // Focus moving within a shadow root never reaches the window.
  menu.getRootNode().addEventListener("focusin", closeOnFocus, options);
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

/** Lines the panel up with the row's end where it would pass the row's edge. */
function fitToRow(menu: HTMLDetailsElement): void {
  menu.classList.remove(styles.fitted!);
  const row = menu.parentElement!.parentElement!.getBoundingClientRect();
  const panel = menu.lastElementChild!.getBoundingClientRect();
  menu.classList.toggle(
    styles.fitted!,
    panel.right > row.right || panel.left < row.left,
  );
}

interface MenuProps {
  /** The glyph before the label, left out where the row is short of room. */
  readonly icon: ComponentType<{ readonly className?: string | undefined }>;
  readonly label: string;
  /** How many of what it holds are on. Zero shows nothing. */
  readonly count?: number;
  /** The panel, given the id of the label that names it. */
  readonly children: (labelId: string) => ReactNode;
}

/** A native disclosure whose panel opens over the table, mounted while open. */
export function Menu({ icon: Glyph, label, count = 0, children }: MenuProps) {
  const labelId = useId();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current!;
    const fit = () => fitToRow(menu);
    fit();
    if (typeof ResizeObserver === "undefined") return;
    // The menus too, since a count that changes in one moves the others.
    const observer = new ResizeObserver(fit);
    observer.observe(menu.parentElement!);
    observer.observe(menu.parentElement!.parentElement!);
    return () => observer.disconnect();
  }, [open]);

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
        <Glyph className={styles.glyph} />
        <span id={labelId}>{label}</span>
        {count > 0 ? <span className={styles.count}>{count}</span> : null}
        <ChevronDownIcon className={styles.icon} />
      </summary>
      {open ? <div className={styles.panel}>{children(labelId)}</div> : null}
    </details>
  );
}
