import { setupWorker } from "msw/browser";

import { handlers } from "./handlers";

/** Set by a start that failed, which leaves MSW unable to start in this document. */
let spent = false;

/** Starts the mock server's service worker for the server page. */
export async function startWorker() {
  if (spent) {
    // A new document can. The address brings the view back.
    location.reload();
    return new Promise<never>(() => {});
  }
  try {
    await setupWorker(...handlers).start({
      serviceWorker: {
        url: "./mockServiceWorker.js",
        // Covers this page under both of its addresses, and no other page.
        options: { scope: "./server" },
      },
      onUnhandledFrame: "bypass",
      quiet: true,
    });
  } catch (cause) {
    spent = true;
    throw cause;
  }
}
