# Changelog

## [0.1.5](https://github.com/funkadelic/YART/compare/v0.1.4...v0.1.5) (2026-12-19)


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
