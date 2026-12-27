# Security policy

## Scope

YART is a client-only static bundle. It has no server, no database, no authentication, no cookies, and no runtime configuration. The requests its pages make for data go to their own origin. Each page fetches its dataset asset, and the server page also asks for `./api/films`, which a service worker scoped to that page answers, so the request never leaves the browser. There is no user data to expose and nothing to log into.

The documentation pages under `/docs/` are built separately and contact other servers. Each page asks GitHub's API for the repository's release, star and fork counts, and a page with a diagram loads Mermaid from unpkg.

That leaves a small surface, and reports about it are still welcome:

- the published site at https://funkadelic.github.io/YART/
- the npm package `yet-another-react-table`
- the source in this repository, including the build and release pipeline
- the committed dependency set

Out of scope: findings that need a compromised host, a modified browser, or a browser extension, since a policy this project can set does not constrain any of them.

## Reporting

Report privately through GitHub, at https://github.com/funkadelic/YART/security/advisories/new. Please do not open a public issue for a suspected vulnerability.

Include what you did, what happened, and what you expected. A link to the running site with the address bar contents, or a failing test, is worth more than a description of either.

You should get an acknowledgement within a week. This is a portfolio project maintained in spare time, so there is no paid bounty and no guaranteed fix window.

## Supported versions

The published site is built from `main`, and `main` is the only supported version of it.

For the npm package, only the latest published release is supported. A fix ships as a new release, with no backports to older ones.
