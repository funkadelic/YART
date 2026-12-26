import { vi } from "vitest";

import { NARROW_QUERY } from "../hooks/useNarrowLayout";
import { PREFERS_DARK_QUERY } from "../theme/resolveTheme";

/**
 * Shared media query stub, for the operating system preference and the narrow
 * layout.
 *
 * The DOM environment implements no matchMedia at all, and the header hosts the
 * theme control, so every test that renders the app or the layout reaches it
 * without knowing anything about theming. This module owns what the stub
 * reports and the listeners subscribed to each query, so a test can move an
 * answer and read back whether a mounted consumer followed.
 *
 * The stub carries only the three members the hooks touch, since anything more
 * would answer to no caller. The global is installed through a helper that takes
 * an unknown value, so consumers still typecheck against the DOM's own
 * declaration.
 */

type MediaPreferenceListener = (event: {
  matches: boolean;
  media: string;
}) => void;

/** The queries answering true. Every other one answers false. */
const matching = new Set<string>();
const mediaListeners = new Map<string, Set<MediaPreferenceListener>>();

/** One query's listeners, apart from the rest so counts do not mix. */
function listenersFor(query: string): Set<MediaPreferenceListener> {
  const listeners =
    mediaListeners.get(query) ?? new Set<MediaPreferenceListener>();
  mediaListeners.set(query, listeners);
  return listeners;
}

/** Moves one query's answer and notifies what is subscribed to it. */
function setMatches(query: string, next: boolean): void {
  if (next) {
    matching.add(query);
  } else {
    matching.delete(query);
  }

  for (const listener of listenersFor(query)) {
    listener({ matches: next, media: query });
  }
}

/**
 * Moves the operating system preference the stub reports and notifies everything
 * currently subscribed, so a test can prove that a mounted consumer follows a
 * change and did not merely read the value once.
 */
export function setPrefersDark(next: boolean): void {
  setMatches(PREFERS_DARK_QUERY, next);
}

/** Moves the stubbed screen into or out of the narrow layout. */
export function setNarrow(next: boolean): void {
  setMatches(NARROW_QUERY, next);
}

/**
 * How many change listeners one query has right now. A test proves an unmount
 * released its subscription by reading zero here instead of assuming it.
 */
export function mediaListenerCount(query = PREFERS_DARK_QUERY): number {
  return listenersFor(query).size;
}

/**
 * Installs the stub and returns it to light and wide. Called per test, because
 * the suite unstubs globals after every case and a module-scope installation
 * would be stripped after the first test in a file, failing every later test in
 * it for a reason unrelated to its subject.
 */
export function installMatchMediaStub(): void {
  matching.clear();
  mediaListeners.clear();

  vi.stubGlobal("matchMedia", (query: string) => {
    return {
      media: query,
      get matches() {
        return matching.has(query);
      },
      // The DOM matches a listener on the event name, so a stub that ignores
      // the name cannot fail on a consumer subscribing to the wrong one.
      addEventListener: (type: string, listener: MediaPreferenceListener) => {
        if (type === "change") {
          listenersFor(query).add(listener);
        }
      },
      removeEventListener: (
        type: string,
        listener: MediaPreferenceListener,
      ) => {
        if (type === "change") {
          listenersFor(query).delete(listener);
        }
      },
    };
  });
}
