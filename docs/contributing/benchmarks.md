# Benchmarks

The suites under `bench/` run the shipping sort, column filter, search, dataset parse, page slice, view state, column and locale code over seeded rows shaped like each dataset. A pull request that changes more than Markdown and `docs/`, other than a release, runs them under [CodSpeed](https://app.codspeed.io/funkadelic/YART), which counts instructions instead of timing them and reports changes against the base branch without failing the build.

```bash
npm run bench
```

Codecov also tracks bundle size. After each build, its standalone analyzer uploads the size of every emitted asset, with no breakdown by module. A pull request that can change the built page shows the difference against `main`, and flags one over 5%. Separately, `src/bundle.test.ts` fails the test suite if the gzipped JavaScript totals more than 90 kB or the CSS more than 3.5 kB. It also fails if dataset rows show up in any JavaScript chunk, which is what importing a dataset as a value instead of a URL does.
