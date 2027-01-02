# Changelog

## [0.5.2](https://github.com/funkadelic/YART/compare/v0.5.1...v0.5.2) (2027-01-02)

### What's new

* The table works the same as in 0.5.1. The fixes in this version are to the demo.
* The guide now shows how to format cells with `renderCell`, for example to add a link or combine two fields: https://funkadelic.github.io/YART/docs/guide/columns/#formatting-cells
* In the demo:
  * Column widths you change in one tab now show in other open tabs of the same page.
  * If a shared link holds a sort that fails, "Show it again" now brings the table back and keeps the sorts that work.
  * On the server page, a request with no answer within 15 seconds is now retried. After three retries the page shows an error with a "Try again" button.


### Fixed

* keep column widths in step between open tabs ([#248](https://github.com/funkadelic/YART/issues/248)) ([4b514a9](https://github.com/funkadelic/YART/commit/4b514a91367fff1cae73c34f1fd359b27bcbd9be))
* recover from a shared link whose sort fails ([#253](https://github.com/funkadelic/YART/issues/253)) ([45393bd](https://github.com/funkadelic/YART/commit/45393bdc4ef5e9d8218e419bddddb3ffe6e5f67a))
* stop a stalled request from leaving the server page busy ([#247](https://github.com/funkadelic/YART/issues/247)) ([36fd6a7](https://github.com/funkadelic/YART/commit/36fd6a725ecce77d473643f0e3bf8a08b3d87abe))


### Changed

* split the table component's file into four ([#252](https://github.com/funkadelic/YART/issues/252)) ([418179d](https://github.com/funkadelic/YART/commit/418179d4a04d3c5867996a174fef76b86f1ece37))


### Documentation

* ship the guide's diagrams as images ([#249](https://github.com/funkadelic/YART/issues/249)) ([e50173c](https://github.com/funkadelic/YART/commit/e50173c7a3b76a7ce828253c24bbb0c2eef80783))
* show how to format table cells ([#245](https://github.com/funkadelic/YART/issues/245)) ([e546959](https://github.com/funkadelic/YART/commit/e546959b812f0ff88c12dc284273489471ecacd5))

## [0.5.1](https://github.com/funkadelic/YART/compare/v0.5.0...v0.5.1) (2026-12-28)

### What's new

* With `stickyHeader` on, absolutely positioned content in a cell, such as a badge, now stays with the table in Safari. Before, it could jump to the top of the page.


### Fixed

* keep absolute cell content inside the sticky-header table in Safari ([#234](https://github.com/funkadelic/YART/issues/234)) ([75039fb](https://github.com/funkadelic/YART/commit/75039fb08a0bde2222455be3b20dc826809780ae))


### Documentation

* add an animated demo to the readme ([#237](https://github.com/funkadelic/YART/issues/237)) ([27d1982](https://github.com/funkadelic/YART/commit/27d1982eaaa24dc35dcd90e8052cb58f90a262e0))
* add npm version, CI, test count and license badges to the readme ([#236](https://github.com/funkadelic/YART/issues/236)) ([5844bd4](https://github.com/funkadelic/YART/commit/5844bd4f75ec6deb0b3473e64f5e124ccb56cd28))

## [0.5.0](https://github.com/funkadelic/YART/compare/v0.4.0...v0.5.0) (2026-12-28)

### What's new

* A column keeps its saved width while it's missing from `columns`, for example when your app shows some columns only to certain roles. Before, resizing another column dropped that width from the value `onColumnWidthsChange` gives you. The value can now include columns that aren't in `columns`.
* On screens 768px wide and narrower, a column's width slider now matches its saved width, even above 480 pixels.
* The project has a new logo.
* **Check these when upgrading:**
  * `--yart-color-brand` and `--yart-color-brand-contrast` are gone. The table never used them. If your own CSS does, set those colors yourself: they were `#f45d48` and `#fff`.
  * If your `package.json` has `^0.4.0`, `npm update` won't install this version. Run `npm install yet-another-react-table@0.5.0`.


### ⚠ BREAKING CHANGES

* add the new logo and remove the unused brand colors ([#232](https://github.com/funkadelic/YART/issues/232))

### Added

* add the new logo and remove the unused brand colors ([#232](https://github.com/funkadelic/YART/issues/232)) ([f4d731c](https://github.com/funkadelic/YART/commit/f4d731c5a5173a6ed6dcd058b8a3c9fe4c443cae))


### Fixed

* keep saved widths of columns missing from the table ([#231](https://github.com/funkadelic/YART/issues/231)) ([6a9a686](https://github.com/funkadelic/YART/commit/6a9a6868724333e9a151a94bacd021c8edfa1d9a))

## [0.4.0](https://github.com/funkadelic/YART/compare/v0.3.0...v0.4.0) (2026-12-28)

### What's new

* The table can now show one page of rows at a time from your server, which does the searching, filtering, sorting and paging. Pass the page as `rows`, and use `server={{ rowCount, page, pageSize }}` to say which page it is and how many rows match in total. Your code makes the requests. The guide has a full example: https://funkadelic.github.io/YART/docs/guide/server-mode/
* With `server` set, pass `filterValues` to give each `filter: "values"` column its list of values. A column without a list has no section in the Filters menu.
* If a page fails to load from your server, the error replaces the table, but the search box and menus stay. Pass `onRetry` to show a retry button. If keyboard focus was in the table or its page controls, it moves to that button.
* In Firefox, Shift+Enter on a header now adds a second sort.
* In Safari, cell content no longer covers the sticky header, and a header you tab to no longer hides under the pinned column.


### Added

* let a server sort, filter and page the table ([#229](https://github.com/funkadelic/YART/issues/229)) ([d93d23f](https://github.com/funkadelic/YART/commit/d93d23f4731f8f7b05c567a0dc172be3d96ab414))


### Fixed

* correct sorting, the sticky header and keyboard focus in Firefox and Safari ([#227](https://github.com/funkadelic/YART/issues/227)) ([ecab0af](https://github.com/funkadelic/YART/commit/ecab0af64bf98da91f43c9100f2f3cb360ce7ed8))


### Documentation

* say the table works in the browser or from a server ([#230](https://github.com/funkadelic/YART/issues/230)) ([ef63cf7](https://github.com/funkadelic/YART/commit/ef63cf7db1799d3abfbd897a65aded489411f479))

## [0.3.0](https://github.com/funkadelic/YART/compare/v0.2.0...v0.3.0) (2026-12-27)

### What's new

* The table's controls are now three buttons, Filters, Sort and Columns, that open menus over the table. Each active filter shows as a chip you can remove. Pass your search box to `DataTable` as `search` to put it in the same row.
* Users can sort by up to three columns, by Shift+clicking headers or from the Sort menu. Pass `onSortsChange` to turn it on. Links made with `serializeTableState` keep every sort, in order.
* Users can resize columns with sliders in the Columns menu or, on screens wider than 768px, by dragging a header edge. Pass `onColumnWidthsChange` to add the controls, and pass the value you get from it back in as `columnWidths`. Save that value yourself if the widths should survive a reload.
* If you write your own labels, add the `sorts` group for the Sort menu and the `columnWidths` group for resizing. `englishTableLabels` already has both.
* A number typed into a range filter is now kept when you press a clear button and let go somewhere else.
* The guides are now a searchable site: https://funkadelic.github.io/YART/docs/
* **Check these when upgrading:**
  * If you write your own filter labels, add `panel`, `values` and `range`, which are now required.
  * The menus open over the table at a `z-index` of 2. If your own dropdown or fixed header has to cover them, give it 3 or more.
  * `TableAction` has a new `sorts` action. If a `switch` in your TypeScript code has to handle every action, it won't compile until you add a `sorts` case.


### Added

* group the table controls into three menus ([#225](https://github.com/funkadelic/YART/issues/225)) ([774c345](https://github.com/funkadelic/YART/commit/774c34536e89d052358362d81092067681ed6e2d))
* resize table columns ([#216](https://github.com/funkadelic/YART/issues/216)) ([5b24b43](https://github.com/funkadelic/YART/commit/5b24b43b173fee833555c9d6f35e6a234117370f))
* sort by several columns ([#217](https://github.com/funkadelic/YART/issues/217)) ([0f93052](https://github.com/funkadelic/YART/commit/0f9305287378015ee760568203f384b8b0520a14))


### Fixed

* keep a typed range bound when a press on clear ends elsewhere ([#210](https://github.com/funkadelic/YART/issues/210)) ([47c71e0](https://github.com/funkadelic/YART/commit/47c71e05e449103dd0beecb8005961c533a66f73))


### Documentation

* list the pinned column's limits ([#214](https://github.com/funkadelic/YART/issues/214)) ([929dab2](https://github.com/funkadelic/YART/commit/929dab277fbd56d2be3de3cc415c5dcd2344b3c7))
* publish the guides as a site ([#219](https://github.com/funkadelic/YART/issues/219)) ([31fe801](https://github.com/funkadelic/YART/commit/31fe801acf407d953accc7e6e7a14461c91691bb))
* say users instead of readers ([#224](https://github.com/funkadelic/YART/issues/224)) ([2273946](https://github.com/funkadelic/YART/commit/2273946293b552f1a1372bd92d95688c15d90bea))
* split the README into guides under docs/ ([#218](https://github.com/funkadelic/YART/issues/218)) ([6990bff](https://github.com/funkadelic/YART/commit/6990bfff2c820caba44c3e3e7f5748a087c0b2aa))

## [0.2.0](https://github.com/funkadelic/YART/compare/v0.1.4...v0.2.0) (2026-12-26)

### What's new

* Readers can show and hide columns. Pass `onHiddenColumnsChange` to `DataTable` to add the control.
* Columns can filter by a list of values or by a numeric range. Set `filter: "values"` or `filter: "range"` on a column and pass `onFiltersChange`. To keep filters in links, pass your columns as the last argument to both `parseTableState` and `serializeTableState`.
* `stickyHeader` keeps the header row in view as the page scrolls, on screens wider than 768px. `pinFirstColumn` keeps the first visible column in view as the table scrolls sideways.
* The column and filter controls need the new `columnVisibility` and `filters` labels. `englishTableLabels` includes both, so add them if you write your own labels.
* **Check this when upgrading:** `parseTableState` and `serializeTableState` now use the `hide` address key, even if you don't show the column control. If your page has its own `hide` parameter, the next address write removes it. A link with `?hide=` can also hide a column, so if your page has no way to show it again, drop `hiddenColumnIds` from the parsed state.


### Added

* add an option to keep the table header in view ([#207](https://github.com/funkadelic/YART/issues/207)) ([77235a9](https://github.com/funkadelic/YART/commit/77235a9cfb67ef38ddec11ab5e8b2cbfbebda904))
* add an option to pin the first visible column ([#208](https://github.com/funkadelic/YART/issues/208)) ([feb0947](https://github.com/funkadelic/YART/commit/feb0947bb837c1a2e3a1dcd8cc16f1153cc30420))
* filter columns by value or range ([#209](https://github.com/funkadelic/YART/issues/209)) ([5d7d3bd](https://github.com/funkadelic/YART/commit/5d7d3bd19ce813cd9175733c00ad13c4a2d4f4b8))
* show and hide table columns ([#206](https://github.com/funkadelic/YART/issues/206)) ([0a4cf54](https://github.com/funkadelic/YART/commit/0a4cf54b2ceeee25c68779762fab8f83856745b4))


### Documentation

* record that nothing reports from production ([#185](https://github.com/funkadelic/YART/issues/185)) ([481f193](https://github.com/funkadelic/YART/commit/481f19304c7c639ddfced1cb46fee4bb67cec941))


### Dependencies

* bump glob and style-dictionary ([#197](https://github.com/funkadelic/YART/issues/197)) ([2c43816](https://github.com/funkadelic/YART/commit/2c43816df9e50d034ffee9e0066d103e130fbb9c))

## [0.1.4](https://github.com/funkadelic/YART/compare/v0.1.3...v0.1.4) (2026-11-27)


### Documentation

* record declining React Compiler for the demo app ([#173](https://github.com/funkadelic/YART/issues/173)) ([3974167](https://github.com/funkadelic/YART/commit/39741678fa570896258cc1996e063115566882a9))

## [0.1.3](https://github.com/funkadelic/YART/compare/v0.1.2...v0.1.3) (2026-11-20)

### What's new

* Screen readers now hear a sort state only on the sorted column. Unsorted headers no longer announce "none".
* On narrow screens, where the table scrolls sideways, keyboard users can tab to it and scroll it with the arrow keys. Tests running in jsdom, which has no `ResizeObserver`, need no stub.
* The demo sorts numbers inside titles and names by value, so "Part 2" comes before "Part 10". To get the same order in your own table, pass `{ numeric: true }` to the collator you give `columns()`.


### Fixed

* announce only the sorted column and let keyboard users scroll a wide table ([#165](https://github.com/funkadelic/YART/issues/165)) ([edd9777](https://github.com/funkadelic/YART/commit/edd9777be9b192eadb30e3fccbc4b6e483b497b3))
* sort numbers inside text by value ([#166](https://github.com/funkadelic/YART/issues/166)) ([be6249e](https://github.com/funkadelic/YART/commit/be6249e37178a2e7bcd495527391eeda54ceefbf))


### Changed

* sort copies with toSorted ([#167](https://github.com/funkadelic/YART/issues/167)) ([52cce0d](https://github.com/funkadelic/YART/commit/52cce0db16cb6cbc4710cef7d11de7a4af081f0d))

## [0.1.2](https://github.com/funkadelic/YART/compare/v0.1.1...v0.1.2) (2026-10-28)


### Documentation

* keep the search debounce ([#141](https://github.com/funkadelic/YART/issues/141)) ([bd26f7e](https://github.com/funkadelic/YART/commit/bd26f7e10353176d38b4214ebf06f9c9096eb19e))

## [0.1.1](https://github.com/funkadelic/YART/compare/v0.1.0...v0.1.1) (2026-10-05)

### What's new

* The package now installs with no dependencies of its own. The sort and pagination icons are drawn inline, so `react-icons` is no longer pulled in, and React is the only peer.


### Changed

* collapse the dataset error codes to three plus a fallback ([#133](https://github.com/funkadelic/YART/issues/133)) ([7008f2a](https://github.com/funkadelic/YART/commit/7008f2a101eab4fcb01216a43f6012242e2f1dba))
* draw the table icons in the repo ([#132](https://github.com/funkadelic/YART/issues/132)) ([321fedf](https://github.com/funkadelic/YART/commit/321fedf9d386d263e6cc89c4a98f1a72fc913e16))
* import dataset errors from loadEnvelope directly ([#130](https://github.com/funkadelic/YART/issues/130)) ([e309856](https://github.com/funkadelic/YART/commit/e309856b9c04041e54c863fb9b002fbbe5192ed6))
* inject the theme and locale boot script from one source ([#128](https://github.com/funkadelic/YART/issues/128)) ([29c132b](https://github.com/funkadelic/YART/commit/29c132b64f6bdc8cff081caf2168b97c3fea41ea))
* share one choice store between the theme and the locale ([#135](https://github.com/funkadelic/YART/issues/135)) ([a41c782](https://github.com/funkadelic/YART/commit/a41c7825466012bf0f9ad98e19d8d0535cd6897e))
* trim three table helpers ([#136](https://github.com/funkadelic/YART/issues/136)) ([06a44ac](https://github.com/funkadelic/YART/commit/06a44ac196d17840a8b7b08fa22778d74a27270f))

## 0.1.0 (2026-10-04)


### Added

* publish the table as an npm package ([#118](https://github.com/funkadelic/YART/issues/118)) ([e9fe150](https://github.com/funkadelic/YART/commit/e9fe15003761e2d04fc0fe95e6b867aef5fac4dd))
