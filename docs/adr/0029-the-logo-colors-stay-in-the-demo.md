# 29. The logo colors stay in the demo

Status: accepted
Date recorded: 2026-12-27

## Context

The package shipped `--yart-color-brand` and `--yart-color-brand-contrast`, though only the demo's header read them. A new logo with a third color would have added one more to the contract of record 14.

## Decision

Both tokens are gone from the package. The logo's two colors live in `src/logo.css`, which `src/index.css` imports and the library build does not reach. Its cells take `--yart-color-border-strong`.

## Consequences

An app that read either token has to set the color itself. The table never read them, so it looks the same.

`src/logo.css` is the second file, after `src/styles/tokens.css`, that may hold a raw color.

This departs from record 14, which calls the token names one-way, and supersedes the part of record 7 that keeps the logo colors in `tokens/`.
