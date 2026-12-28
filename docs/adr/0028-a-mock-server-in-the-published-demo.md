# 28. The published demo runs a mock server on a page of its own

Status: accepted
Date recorded: 2026-12-27

## Context

The cities and films pages download a dataset once and then work in the browser, so nothing in the demo showed a request being canceled, retried or answered late. There is also no server to deploy.

## Decision

A third shell, `server.html`, whose requests to `./api/films` are answered by the service worker of MSW. The worker file sits at the root of the site with the scope `./server`, a prefix that takes in `/server.html` and `/server` and no other page the site has.

MSW is a dev dependency, loaded through a dynamic import. The mock server reuses the table's own functions to parse the query, filter, sort and page, over the films dataset. The JavaScript size limit is counted per page.

## Consequences

The server page loads 249,386 bytes of gzipped JavaScript, against 89,804 for the cities page and 90,194 for the films page. 157,363 of them are the mock server's chunk. About 117,000 of those are `tldts`, the public suffix list that MSW pulls in through its cookie handling, measured by building with a stub in its place.

Building with and without the third entry shows it adding 404 bytes to the cities page and 689 to the films page. The build also writes one stylesheet for every page, because two files compressed worse than one.

The content security policy did not change. `worker-src` is not set, so the worker is allowed by `script-src`.

A handler is not told that its request was canceled, so the page counts cancellations itself. The handlers run on the page's own thread, which is why the mock serves the films and not the much larger city list.

MSW calls `Promise.withResolvers`, which Firefox has had since 121 according to MDN, one release above the oldest Firefox the README lists. With the method removed in Chromium, the server page showed its load error and the retry button. The other two pages load no MSW code.

The end-to-end suite runs the server page in Chromium, Firefox and Playwright's WebKit build. It has not been run in Safari itself.

There is still no router, although record 1 expected one with a third shell. A worker takes control of a document by the path it was loaded from. Behind a router the three views would share one document, so the worker would stay in control, or stay away, whichever view the user moved to. With a document per page it controls only one.

## Refused

A public API. The policy lets a page connect only to its own origin, and a failure could not be produced on demand.

A mock with no worker, a function standing in for `fetch`. The page's request code would then be exercised against a stand-in instead of requests the browser makes.

A stub in place of the suffix list. It would save those bytes on one demo page by patching the internals of a dependency.

This extends record 4 and supersedes the part of record 1 that expects a router with a third shell.
