# Pagination

The table slices the page itself, so pass it every matching row, unless you use [server mode](server-mode.md), where your server slices and clamps the page. `onPageChange` and `onPageSizeChange` report what the user picked, and a `pageSize` action returns the table to page 1.

## Page sizes

The page size select offers `PAGE_SIZE_OPTIONS`, a fixed package export: 10, 25, 50 and 100. The default is `DEFAULT_TABLE_STATE.pageSize`, 10, and it has to be one of the options. The same list validates `size` in the address, so a link naming a size that was removed opens at the default.

The first, previous, next and last controls hide when there is only one page; the page size select stays. With no rows at all, the `empty` label replaces the table and its page controls. A page past the end of the results shows the last page without changing the stored page.
