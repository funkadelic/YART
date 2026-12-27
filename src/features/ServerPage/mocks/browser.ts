import { setupWorker } from "msw/browser";

import { handlers } from "./handlers";

/** Starts the mock server's service worker for the server page. */
export async function startWorker() {
  await setupWorker(...handlers).start({
    serviceWorker: {
      url: "./mockServiceWorker.js",
      // Covers this page under both of its addresses, and no other page.
      options: { scope: "./server" },
    },
    onUnhandledFrame: "bypass",
    quiet: true,
  });
}
