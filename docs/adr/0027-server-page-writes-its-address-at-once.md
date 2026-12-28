# 27. The server page writes its address as soon as the user asks

Status: accepted
Date recorded: 2026-12-27

## Context

Record 11 holds the address back until a sort is on screen, because a comparator that throws would otherwise be saved in a link. On the server page the table sorts nothing, so no comparator can throw while it renders, and an answer can take seconds.

## Decision

The server page writes its address in the render that asks. The cities and films pages keep record 11, which stands for them.

Both rules are one switch, `waitsForSort`, in one hook, `useTableView`, which holds the view state, the address write and the back-navigation listener for all three pages. The site still has one address writer and still calls `replaceState` only.

## Consequences

While an answer is on its way, the address names a view that is not on screen yet, and a link copied then opens that view. After a failure the address names what failed, so a reload asks for it again.

Record 10 refused a hook because the two components it would have left differed only in identifiers. The pages that share this one differ in how they load, so it has two real users: the page over a dataset and the page over a server.

This extends record 2, departs from record 11 on one page, and supersedes the part of record 10 that keeps the view state and the address inside the dataset page.
