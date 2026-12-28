import { getResponse } from "msw";

import { handlers } from "../features/ServerPage/mocks/handlers";

/** A fetch for tests with no worker: the mock handlers answer /api/, `dataset` the rest. */
export function answeringFetch(dataset: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = new URL(
      input instanceof Request ? input.url : input,
      location.href,
    );
    if (!url.pathname.includes("/api/")) return dataset(input, init);

    const response = await getResponse(handlers, new Request(url, init));
    if (!response) throw new Error(`No mock handler takes ${url.pathname}`);
    return response;
  };
}
