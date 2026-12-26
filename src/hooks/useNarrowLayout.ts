import { useSyncExternalStore } from "react";

/** The stylesheet's own breakpoint for the narrow layout. */
export const NARROW_QUERY = "(width <= 768px)";

/** Asked once, or the reader and the subscription below could disagree. */
function supportsMediaQueries(): boolean {
  return typeof window.matchMedia === "function";
}

/** Follows the layout, where there is media query support to follow it with. */
function subscribe(onStoreChange: () => void): () => void {
  if (!supportsMediaQueries()) {
    return () => {};
  }

  const query = window.matchMedia(NARROW_QUERY);
  query.addEventListener("change", onStoreChange);

  return () => {
    query.removeEventListener("change", onStoreChange);
  };
}

/** No media query support reads as wide. */
function readNarrow(): boolean {
  return supportsMediaQueries() && window.matchMedia(NARROW_QUERY).matches;
}

/** What a disabled caller subscribes to. */
const subscribeNothing = () => () => {};

/** The answer for a disabled caller and for a server render. */
const wide = () => false;

/** Whether the narrow layout is on screen. Always false while not enabled. */
export function useNarrowLayout(enabled: boolean): boolean {
  return useSyncExternalStore(
    enabled ? subscribe : subscribeNothing,
    enabled ? readNarrow : wide,
    wide,
  );
}
