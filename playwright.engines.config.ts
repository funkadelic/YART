import { defineConfig } from "@playwright/test";

import base from "./playwright.config";

// The end-to-end specs in Firefox and WebKit, run by
// .github/workflows/engines.yml. It is not a required check.

// Chromium only: the DevTools protocol, and snapshots archived for Chromatic.
const CHROMIUM_ONLY_FILES = ["latency.spec.ts", "visual.spec.ts"];
const CHROMIUM_ONLY_TOUCH = /a touch held past the pause/;

export default defineConfig({
  ...base,
  projects: [
    {
      name: "firefox",
      use: { browserName: "firefox" },
      testIgnore: CHROMIUM_ONLY_FILES,
      grepInvert: [
        CHROMIUM_ONLY_TOUCH,
        // Known bug: a click made by Shift+Enter arrives without shiftKey.
        /Shift\+click and Shift\+Enter build the order/,
      ],
    },
    {
      name: "webkit",
      use: { browserName: "webkit" },
      // Safari has no forced colors mode.
      testIgnore: [...CHROMIUM_ONLY_FILES, "forced-colors.spec.ts"],
      grepInvert: [
        CHROMIUM_ONLY_TOUCH,
        // The spec's own assumptions: how a fetch is labeled, and which arrow
        // key raises a right-to-left slider.
        /fetches the content-hashed dataset asset/,
        /a phone and a desktop keep their own widths in ar-XB/,
        // Known bug: right to left, a focused control stays under the pinned column.
        /in ar-XB scrolls a focused sort button clear/,
        /a long name stays within the cap/,
        // Known bug: a z-index in a cell puts it over the sticky header.
        /content with a z-index in a cell stays under the header/,
      ],
    },
  ],
});
