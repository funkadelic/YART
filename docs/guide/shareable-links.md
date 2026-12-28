# Shareable links

The search term, the sorts, the page, the page size, the hidden columns and the column filters can all live in the query string, so a view can be copied out of the address bar and reopened as itself. `parseTableState` reads them and `serializeTableState` writes them. The table never touches the address, so the container calls both:

```tsx
import { useEffect, useState } from "react";
import {
  DEFAULT_TABLE_STATE,
  parseTableState,
  serializeTableState,
  type TableState,
} from "yet-another-react-table";

/** Table state read from the address once, and written back as it changes. */
export function useAddressState<Id extends string>(columnIds: readonly Id[]) {
  const [state, setState] = useState<TableState<Id>>(() => ({
    ...DEFAULT_TABLE_STATE,
    ...parseTableState(window.location.search, columnIds),
  }));

  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const next = serializeTableState(state, search);
    if (next === search) return;
    window.history.replaceState(
      window.history.state,
      "",
      (next || pathname) + hash,
    );
  }, [state]);

  return [state, setState] as const;
}
```

The hook reads `window` on its first render, so use it only where nothing renders on a server. It leaves column filters out of the address. To carry them, pass your columns to both functions, as [Filtering columns](search-and-filters.md#filtering-columns) shows.

## The keys

- Five fixed keys: `q`, `sort`, `page`, `size`, and `hide`. A descending sort is the column id behind a hyphen, so `?sort=-population` is population, largest first. `sort` repeats once per sort, the first sort first, as in `?sort=country&sort=-population`. `hide` repeats once per hidden column, as in `?hide=capital&hide=countryIso3`
- A filter's key is `filter.` and the column id, once per chosen value or bound, as in `/?filter.country=Japan&filter.population=min.1000000`. A range takes `min.` and `max.` values under one key, and the blank capital is an empty value, `?filter.capital=`
- A value equal to its default is left out, so the plain view is a bare path
- Every parameter is validated on its own and falls back on its own, so `?page=0&size=25` still opens at 25 rows a page
- Parameters the app does not own, a tracking tag for instance, survive the write untouched

`parseTableState` and `serializeTableState` own the five keys `q`, `sort`, `page`, `size` and `hide`, so a host page that already uses one of them for something else has to rename its own. A caller that passes them its columns also gives them every key opening with `filter.`.

## How the demo keeps the address in step

```mermaid
flowchart TD
    address["Address"] -->|"parseTableState on load and on popstate"| state["Table state"]
    state --> settled{"Sorts on screen yet?"}
    settled -->|no| wait["Wait for onSortSettled"]
    wait --> settled
    settled -->|yes| same{"Same as the address?"}
    same -->|yes| nothing["Write nothing"]
    same -->|no| write["replaceState"]
    write --> address
```

`DatasetPage` does three things the hook above leaves out. It listens for `popstate`, waits for a large sort to reach the screen, and catches the error a browser throws when it limits history writes. The demo's server page does not wait for `onSortSettled`: it writes the address as soon as the user asks, for the reason in [decision record 27](../adr/0027-server-page-writes-its-address-at-once.md).

- Written with `replaceState` rather than `pushState`, so one Back press leaves the site instead of walking back through positions nobody asked to record
- One address is one view, per resolved locale: the query string carries the search term, the sorts, the page, the page size, the hidden columns and the column filters, and the resolved locale is deliberately not among them, so two users opening the same link get the same search, sorts and filters, with text ordered and numbers formatted by their own locale. Putting the locale in the address would force the sender's language on the recipient and would make the locale part of the table's view state

Decision records [2](../adr/0002-url-holds-the-view-state.md) and [11](../adr/0011-address-waits-for-a-settled-sort.md) have the reasoning.
