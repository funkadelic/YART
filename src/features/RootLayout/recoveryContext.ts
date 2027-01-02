import { createContext } from "react";

/** What the error boundary tells the page below it, and hears back. */
export interface Recovery {
  /** How many times the page has failed again since the user asked for it back. */
  readonly attempt: number;
  /** Called when the rows show or the user changes the sorts, so the next failure is new. */
  readonly endRecovery: () => void;
}

/** The recovery of the nearest error boundary. */
export const RecoveryContext = createContext<Recovery>({
  attempt: 0,
  endRecovery: () => {},
});
