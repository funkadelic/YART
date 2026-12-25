# 21. An opt-in sticky header on wide screens

Status: accepted
Date recorded: 2026-12-25

## Context

At 100 rows a page the column names and their sort buttons scroll out of view. A sticky cell stays inside its nearest scroll container, and `overflow: hidden` on the table's wrapper made one that never scrolls. At 768px and below the wrapper scrolls sideways, so it has to stay a scroll container there. A stuck header also changes how the table stacks against the host page.

## Decision

`DataTable` takes an optional `stickyHeader`, off by default, and both demo pages pass it. Without it the table is laid out as before. Turning it on for every consumer was refused, since on upgrade the header would have covered a host's own fixed header or dropdown.

With it, above 768px the wrapper uses `overflow: clip`, which rounds the corners without making a scroll container, and the header cells are sticky. The table uses separate borders there, because collapsed borders stay behind when a cell sticks. The wrapper is its own stacking context, so the header's `z-index` stays inside the table, and the body is one too, so a `z-index` in a cell stays under the header. The selectors use child combinators, which leaves a table rendered inside a cell alone.

A host with a fixed header of its own sets `--yart-sticky-offset`. It is read with a zero fallback and declared nowhere, so it can be set on the root or on any ancestor of the table. Overriding the cells' inset through a class name was refused, since class names are best effort. Registering the property with `@property`, which would accept a unitless zero, was refused too, because the floor includes Firefox 120 and `@property` arrives in 128.

A link, a button, a form field, a `summary`, or an element with `tabindex` or `contenteditable` in one of the table's own cells gets a `scroll-margin-block-start` of the offset plus the height of a two-line header, built from the padding token and the font size, so a control tabbed to backward does not stop behind the header. The rule has no specificity, so a consumer's own unlayered scroll margin wins. A layered one, such as a Tailwind utility, does not.

## Consequences

The header sticks within the nearest ancestor that has `overflow: hidden`, `auto` or `scroll`, not always the window. The offset applies inside that ancestor too, so the ancestor has to reset it to `0px`.

A host header or dropdown that overlaps the table needs a `z-index` of 1 or more.

A clipped box cannot be scrolled by script, so on wide screens a control pushed past the table's edge is no longer scrolled into view when it takes focus.

A popover rendered inside a cell cannot rise above a host element that has a `z-index`. The body is positioned, so absolute content in a cell with no positioned ancestor of its own is placed against the body and clipped by the wrapper.

Other focusable elements, such as an `iframe`, get no margin and can take focus behind the header. The listed ones also get it inside a cell's own scroller, where no header is in the way.

A header label that wraps to three lines, or a line height above 1.5, can leave part of a focused control behind the header.

The sticky header and the focus clearance are tested in Chromium alone.

This extends record 14.
