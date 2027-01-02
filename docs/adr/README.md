# Decision records

One file per decision that shaped this codebase, written so a reader can see the argument behind the result. Each record says what the situation was, what was chosen, and what that choice costs.

Most of these were made during the build and written down on 2026-09-15, so the dates record when the reasoning was captured rather than when the code landed. A record is not revised when the code changes. A reversal gets a new record that supersedes the old one.

| Record                                               | Decision                                                                               |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [1](0001-two-html-shells.md)                         | Two HTML shells instead of a client-side router                                        |
| [2](0002-url-holds-the-view-state.md)                | The address holds the view state, written by one component                             |
| [3](0003-domain-free-table.md)                       | The table is generic over its row type and holds no words                              |
| [4](0004-dataset-as-a-fetched-asset.md)              | The dataset ships as a fetched asset, not as an import                                 |
| [5](0005-one-intl-instance-per-locale.md)            | One Intl instance per locale, built in one module                                      |
| [6](0006-coverage-measured-over-jsdom.md)            | The coverage gate is measured over the jsdom suite alone                               |
| [7](0007-tokens-in-dtcg-json.md)                     | Design tokens are authored as DTCG JSON                                                |
| [8](0008-no-row-virtualization.md)                   | Rows are not virtualized                                                               |
| [9](0009-cold-sort-across-frames.md)                 | A cold sort runs across frames, a repeat reuses its order                              |
| [10](0010-one-generic-dataset-page.md)               | One generic page serves both datasets                                                  |
| [11](0011-address-waits-for-a-settled-sort.md)       | The address waits for a sort to reach the screen                                       |
| [12](0012-published-as-an-npm-package.md)            | The table is published as an npm package, released by release-please                   |
| [13](0013-floor-at-native-light-dark.md)             | The browser floor is native light-dark(), so the table follows the page's color scheme |
| [14](0014-prefixed-layered-tokens.md)                | The shipped tokens are prefixed with yart and their defaults are layered               |
| [15](0015-one-boot-script-injected-at-build.md)      | One boot script, injected into every shell                                             |
| [16](0016-icons-drawn-in-the-repo.md)                | The icons are drawn in the repo instead of taken from an icon library                  |
| [17](0017-search-keeps-its-debounce.md)              | The search keeps its debounce                                                          |
| [18](0018-no-react-compiler.md)                      | The demo app is not compiled with React Compiler                                       |
| [19](0019-nothing-reports-from-production.md)        | Nothing reports from production: no error reporting, no field Web Vitals               |
| [20](0020-hidden-columns-are-view-state.md)          | Hidden columns are view state, carried by the address                                  |
| [21](0021-sticky-header-on-wide-screens.md)          | The sticky header is opt-in, on wide screens, with one property for its offset         |
| [22](0022-column-filters.md)                         | Column filters run in the table and travel in the address                              |
| [23](0023-column-widths.md)                          | Column widths are a prop of their own, one list per layout                             |
| [24](0024-sort-by-several-columns.md)                | A table sorts by up to three columns, and names the first to assistive technology      |
| [25](0025-controls-in-three-menus.md)                | The table controls are three menus that open over the table                            |
| [26](0026-one-page-from-a-server.md)                 | The table can show one page that a server sorted and counted                           |
| [27](0027-server-page-writes-its-address-at-once.md) | The server page writes its address as soon as the user asks                            |
| [28](0028-a-mock-server-in-the-published-demo.md)    | The published demo runs a mock server on a page of its own                             |
| [29](0029-the-logo-colors-stay-in-the-demo.md)       | The logo colors are the demo's and not in the package                                  |
| [30](0030-a-failing-linked-sort-is-dropped.md)       | A page that keeps failing comes back without the sort that fails                       |
| [31](0031-download-matching-rows-as-csv.md)          | The download holds every matching row, as raw values in CSV                            |

[Front-end practices](../frontend-practices.md) is the survey these sit under: what the repo already does, what it has adopted, and what it weighed and skipped.
