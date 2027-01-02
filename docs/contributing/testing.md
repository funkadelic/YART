# Testing

## Unit tests

The suite drives the component the way a user does, through roles and labels rather than internals. The page imports and the `rows` fixture are left out here:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { it, expect } from "vitest";

it("sorts by population descending on the second activation", async () => {
  const user = userEvent.setup();
  render(
    <DatasetPage
      config={{ ...CITY_PAGE, search: () => Promise.resolve(rows) }}
    />,
  );
  await screen.findByRole("table");

  // The activation lives on the button, the state lives on the cell.
  const header = screen.getByRole("columnheader", { name: /Population/ });
  const sortButton = screen.getByRole("button", { name: "Population" });

  await user.click(sortButton); // ascending
  await user.click(sortButton); // descending

  expect(header).toHaveAttribute("aria-sort", "descending");
});
```

The assertions read `aria-sort`, the same attribute a screen reader announces, so a passing test is evidence the announcement is right.

The server page is tested without a service worker. The handler tests pass requests to MSW's `getResponse`, the page's own tests stub `fetch`, and its accessibility sweep stubs `fetch` to hand `/api/` requests to the same handlers.

## Integration tests

A second suite under `e2e/` runs in a real browser against a production build, covering what a simulated DOM cannot show:

- reopening a link restores the search, sort, page, hidden columns and filters it carries
- Back and Forward move through history the way the shareable-link design intends
- the theme and the language are stamped before the first paint rather than after the page loads
- the dataset arrives over the network as a separate content-hashed asset
- sorting, filtering, paging, changing the page size and searching stay responsive with the processor slowed fourfold
- the films page keeps an address of its own, independent of the cities page
- the server page is answered by its service worker under the shipped content security policy, and the cities and films pages get no worker
- the server page keeps its view through a reload, filters, retries a failed request, shows old rows during a slow one and cancels a replaced one
- the header row and the first column stay in view as the page and the table scroll
- the menus above the table open over it, stay on screen on a phone, and close on Escape, on a click outside and as focus leaves
- the page stays legible when the operating system forces its own color palette
- no page scrolls sideways on a phone-width screen, in any language

CI runs this suite in Chromium. On pull requests that change more than documentation, and on demand from the Actions tab, most of it also runs in Playwright's current Firefox and WebKit builds. Those two checks do not block a merge, and they do not test the oldest supported versions. `playwright.engines.config.ts` lists the tests each engine skips, with the reason. To run one locally, build first, then run `npx playwright install --with-deps firefox` and `npx playwright test --config playwright.engines.config.ts --project firefox`, or the same with `webkit`.

After the end-to-end suite, CI runs Lighthouse three times on the cities and films pages in mobile mode against the same build, writes the median of each metric to the job summary and attaches the reports. Pull requests from this repository also get the table as a comment; those from forks and Dependabot do not. It is advisory, so a slow score or a failed audit never fails the build; `npm run lighthouse` runs it locally after `npm run build`, on the same headless Chromium the browser suites use.

## Code coverage

The pipeline sends two reports to [Codecov](https://codecov.io/gh/funkadelic/YART): the coverage the hundred percent gate is measured on, and a JUnit report from each of the three suites. A test that fails intermittently is flagged as a flake.

## Mutation testing

[StrykerJS](https://stryker-mutator.io) is configured for mutation testing, run by hand as `npm run test:mutation`. A run takes about ten minutes and writes `reports/mutation/mutation.html`, which is gitignored.

## Visual regression tests

`e2e/visual.spec.ts` captures how the table renders: the cities page in its default view, a searched, sorted and paged view, the dark theme, a right-to-left language, empty results and a hovered row, plus the films page in its default view and a right-to-left language, and the server page with two filters set. [Chromatic](https://www.chromatic.com/) compares each snapshot with the accepted baseline. CI uploads them on pull requests and on `main`, where changes are accepted automatically. Locally, `npm run chromatic` uploads the snapshots a full `npm run test:e2e` archived.

## Static analysis

[fallow](https://github.com/fallow-rs/fallow) reads the TypeScript tree without running it and reports unused files, exports and dependencies, duplicated code, and a maintainability score per file. Run it by hand with `npm run fallow`. It exits non-zero on a finding of error severity but does not run in CI, so a finding never breaks the build.

Two other analyzers run in CI. [SonarQube Cloud](https://sonarcloud.io/project/overview?id=funkadelic_yart) scans every push to `main` and each pull request that changes the code it covers, except those from Dependabot and forks, and reads the coverage report alongside the code. [CodeQL](https://codeql.github.com/), through GitHub's default setup, checks the JavaScript, TypeScript and workflow files on pushes to `main`, on pull requests, and once a week.
