import { Component } from "react";

import { RecoveryContext, type Recovery } from "./recoveryContext";
import styles from "./RootLayout.module.css";

import type { ReactNode } from "react";

/**
 * The retry that leaves out every sort. Before it, each of the three a table
 * takes is left out once and tried alone once.
 */
const LAST_ATTEMPT = 7;

/**
 * The fallback's two strings, as props because a class cannot call a hook. The
 * fallback shows this authored copy and never the throw's own message, which is
 * engine text and mild information disclosure.
 */
export interface ErrorBoundaryLabels {
  readonly message: string;
  readonly action: string;
}

export interface ErrorBoundaryProps {
  children: ReactNode;
  labels: ErrorBoundaryLabels;
}

interface ErrorBoundaryState {
  hasError: boolean;
  recovery: Recovery;
}

// The only render-fallback mechanism React offers. It cannot catch a promise
// rejection, which is why the table keeps its own inline error region.
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  /** The next retry's number. 0 means the page is not being brought back. */
  private next = 0;

  /** The next failure is a new one, and gets the fallback. */
  private readonly endRecovery = () => {
    this.next = 0;
  };

  state: ErrorBoundaryState = {
    hasError: false,
    recovery: { attempt: 0, endRecovery: this.endRecovery },
  };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  /**
   * A page that fails again after it was shown again is retried with fewer
   * sorts. Nothing is reported: a client-only bundle has nowhere to send it.
   */
  componentDidCatch() {
    if (this.next > 0 && this.next <= LAST_ATTEMPT) this.retry();
  }

  // Resetting state re-renders the children. A reload would re-download the
  // whole dataset to recover from a probably render-local fault.
  private retry() {
    this.setState({
      hasError: false,
      recovery: { attempt: this.next, endRecovery: this.endRecovery },
    });
    this.next += 1;
  }

  // A press starts over, with every sort.
  handleReset = () => {
    this.next = 0;
    this.retry();
  };

  render() {
    if (this.state.hasError) {
      // a11y: role alert, because the content it replaces is gone. Same
      // reasoning the inline error region already records.
      return (
        <div className={styles.fallback} role="alert">
          <p>{this.props.labels.message}</p>
          <button
            type="button"
            className={styles.fallbackButton}
            onClick={this.handleReset}
          >
            {this.props.labels.action}
          </button>
        </div>
      );
    }

    return (
      <RecoveryContext value={this.state.recovery}>
        {this.props.children}
      </RecoveryContext>
    );
  }
}
