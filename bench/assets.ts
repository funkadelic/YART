// Preloaded by `npm run bench`, after tsx.

import { registerHooks } from "node:module";

/**
 * Handles the two imports Node cannot load without a bundler: a stylesheet
 * becomes an empty module, and a dataset imported with ?url becomes its URL.
 */
registerHooks({
  load(url, context, nextLoad) {
    if (/\.s?css$/.test(url)) {
      return {
        format: "module",
        source: "export default {};",
        shortCircuit: true,
      };
    }
    if (url.endsWith(".json?url")) {
      return {
        format: "module",
        source: `export default ${JSON.stringify(url)};`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});
