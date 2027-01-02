# 19. Nothing reports from production

Status: accepted, superseded in part by [30](0030-a-failing-linked-sort-is-dropped.md)
Date recorded: 2026-10-07

## Context

The demo is a static bundle on GitHub Pages with no server. A render-time throw lands in `ErrorBoundary`, a failed fetch lands in the table's error region, and both show only to the reader who hit them. Nobody else hears about either, and nothing collects Web Vitals from real visits.

Reporting either one needs somewhere to send it: a hosted service such as Sentry, or an endpoint of our own. Both add a dependency or a server, a `connect-src` origin beyond `'self'`, and a privacy notice for a page that today collects nothing.

## Decision

The app reports nothing. `ErrorBoundary` omits `componentDidCatch`, the page makes no request but the dataset, and the CSP keeps `connect-src 'self'`.

Performance is measured in CI instead, by the CodSpeed benchmarks, the interaction latency spec in `e2e/latency.spec.ts` and the advisory Lighthouse step.

## Consequences

A failure in production is known only if a reader files an issue. A fault that gets past the test gates stays unseen until then.

Lab numbers stand in for field numbers. A device or network slower than the Lighthouse mobile profile goes unmeasured.

The published package is unaffected: a host wraps the table in its own error boundary and reports however it already does.

Revisit when the app gains a backend or real users whose failures matter to someone other than themselves. Then the work is `componentDidCatch` and a `web-vitals` call sending to one reporter, plus a CSP origin for it.
