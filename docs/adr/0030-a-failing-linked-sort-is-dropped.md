# 30. A page that keeps failing comes back without the sort that fails

Status: accepted
Date recorded: 2027-01-01

## Context

Record 11 keeps a sort that fails out of the address. It left the case where the address already names the sort: a link that carries it, or a search or language change that sorts again under it. "Show it again" then restored the view from that address and threw again, however often it was pressed.

## Decision

"Show it again" first restores the whole view from the address, sorts included. If the page fails again before its rows are on screen, the error boundary retries it in the same press. Those retries leave out one sort each, starting with the last, then try each of three sorts alone, and the last one leaves out all of them. The search, page, page size, hidden columns and filters stay.

The address keeps the linked sorts until a retry with fewer has reached the screen, as record 11 has it for any sort. The one writer of record 2 writes it then, so a reload does not bring the failing sort back.

The boundary passes the number of the retry down in a context, and the view calls back through it when the table reports its sorts on screen or the user changes them. A failure after that is a new one: the fallback returns, and the next press starts again with every sort.

The server page keeps its sorts in every retry. The table does not sort there, so no comparator can have thrown.

## Consequences

A working sort survives when other sorts fail, beside it or in its place, and an unrelated error that does not come back keeps it too.

The boundary cannot tell a failed sort from another error. When a cell throws for one row, leaving out a sort can move that row off the page, and the sort is then dropped although it worked. An error that fails every retry brings the fallback back, and the address keeps its sorts.

Over 5,000 rows each retry can be a sort across frames, so a press can take up to eight of them.

The boundary now has `componentDidCatch`, which record 19 says it omits. It only retries, and still reports nothing.

This closes what record 11 left open.

## Refused

Dropping every sort on the first press. It loses a working sort whenever a different one fails.

Having the table name the column whose comparator threw. It would change what the package throws for the sake of one page's recovery.
