# Setup and scripts

The [README](https://github.com/funkadelic/YART#running-the-demo) covers installing and starting the dev server.

The history contains a one-time commit that reformatted every file. Run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once in your clone so `git blame` skips it and keeps pointing at the commit that wrote each line.

## Scripts

| Script                    | What it does                                                                  |
| ------------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`             | Start the dev server with hot reload                                          |
| `npm run build`           | Build the production bundle                                                   |
| `npm run build:lib`       | Build the npm package into `lib/`                                             |
| `npm run preview`         | Serve the built bundle locally                                                |
| `npm test`                | Run the test suite once                                                       |
| `npm run test:watch`      | Run the test suite in watch mode                                              |
| `npm run test:coverage`   | Run the test suite once with coverage, which CI enforces at 100%              |
| `npm run test:browser`    | Run the accessibility checks in a real Chromium                               |
| `npm run test:e2e`        | Run the end-to-end suite in a real Chromium against a built bundle            |
| `npm run test:package`    | Pack the package and check the tarball a consumer installs                    |
| `npm run lighthouse`      | Audit the cities and films pages on a built bundle and report the medians     |
| `npm run test:mutation`   | Change the source a piece at a time and report what no test catches           |
| `npm run chromatic`       | Upload the snapshots a full `npm run test:e2e` archived, for visual review    |
| `npm run bench`           | Run the benchmark suites and print a table per suite                          |
| `npm run typecheck`       | Check types without emitting output                                           |
| `npm run fallow`          | Report unreachable code, duplication and per-file maintainability             |
| `npm run lint`            | Run ESLint then Stylelint; an ESLint warning fails it (`lint:fix` to autofix) |
| `npm run format`          | Run Prettier                                                                  |
| `npm run format:check`    | Check formatting without rewriting anything                                   |
| `npm run generate:cities` | Regenerate the committed cities asset from the upstream CSV export            |
| `npm run generate:films`  | Regenerate the committed films asset from the recorded SPARQL query           |
| `npm run record:demo`     | Record the README's animated demo from a built bundle; needs `ffmpeg`         |
| `npm run tokens:build`    | Regenerate the committed token stylesheet from the files in `tokens/`         |

`npm run test:browser` and `npm run test:e2e` both drive a real Chromium. `npm ci` downloads neither that browser nor the system libraries it needs, so a clean clone fetches both once with `npx playwright install --with-deps --only-shell chromium`, whose `--with-deps` half needs `sudo` on Linux. CI runs that same command, so every path installs the same binary.

`npm run test:e2e` serves a production build rather than making one, so run `npm run build` first. Without a build, or with one older than the code, it stops at once and names the command to run.

Both are optional for ordinary development. `npm test` needs nothing extra, and the accessibility sweep runs only under `npm run test:browser`.

The three suites CI runs each write a JUnit report into `junit/`, which is gitignored. Only the Codecov upload reads them.

## Previewing the docs site

The pages under `docs/` are also published at [funkadelic.github.io/YART/docs](https://funkadelic.github.io/YART/docs/), built with [Zensical](https://zensical.org/). Previewing it is the only thing in this repo that needs Python, version 3.13 or later.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements-docs.txt
.venv/bin/zensical serve
```

CI builds the site on every pull request and fails on a broken link. A new page also needs a line in the `nav` list in `zensical.toml`, except a decision record, which the index in `docs/adr/README.md` links.

Diagrams are SVG files in `docs/assets/diagrams/`, so no page loads a script to draw one. Each has its Mermaid source beside it in a `.mmd` file. To change a diagram, edit that file and replace the SVG with one [Mermaid](https://mermaid.js.org/) renders from it, in its [live editor](https://mermaid.live/) for example. The settings at the top of the file keep the text and lines readable on both the light and the dark page. Update the image's alt text too, since it says what the diagram shows.

## Browser targets

`BUILD_TARGET` in `vite.shared.ts` is the one place the supported browser versions live, shared by the app build and the library build. It names them explicitly instead of taking the bundler default, so a Vite upgrade cannot change which browsers the output targets. Lightning CSS minifies the stylesheet against the same targets, so the array decides both which syntax is lowered and which vendor prefixes the stylesheet gets.

To raise the floor, edit that array and the list in the [README](https://github.com/funkadelic/YART#browser-support).

## Stack

- [TypeScript](https://www.typescriptlang.org)
- [React](https://reactjs.org)
- [Vite](https://vitejs.dev/)
- [Vitest](https://vitest.dev) and [Testing Library](https://testing-library.com/)
- [Playwright](https://playwright.dev) for the end-to-end suite
- [Sass](https://sass-lang.com/) for the CSS Modules stylesheets
- [Style Dictionary](https://styledictionary.com/) for the design tokens, written in the [DTCG](https://www.designtokens.org/) format
- [axe-core](https://github.com/dequelabs/axe-core) for the accessibility sweeps
- [Chromatic](https://www.chromatic.com/) for the visual regression snapshots
- [Lighthouse](https://developer.chrome.com/docs/lighthouse) for the advisory performance audit
- [CodSpeed](https://codspeed.io/) and [tinybench](https://github.com/tinylibs/tinybench) for the benchmarks
- [ESLint](https://eslint.org/), [Stylelint](https://stylelint.io/), and [Prettier](https://prettier.io/)
