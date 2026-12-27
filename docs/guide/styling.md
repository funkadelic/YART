# Styling

The table takes every color, spacing, font size and corner radius from CSS custom properties, and those properties are the stable contract. The stylesheet's class names, `yart-<Component>__<class>`, are best-effort and may change in any release, so override through the properties rather than the classes.

| Family    | Properties                                                                                                                                                                                                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Color     | `--yart-color-surface`, `--yart-color-surface-raised`, `--yart-color-surface-hover`, `--yart-color-text`, `--yart-color-text-muted`, `--yart-color-border`, `--yart-color-border-strong`, `--yart-color-rule`, `--yart-color-accent`, `--yart-color-error`, `--yart-color-focus-ring`, `--yart-color-brand`, `--yart-color-brand-contrast` |
| Space     | `--yart-space-1`, `--yart-space-1-5`, `--yart-space-2`, `--yart-space-2-5`, `--yart-space-3`, `--yart-space-4`, `--yart-space-5`, `--yart-space-6`, `--yart-space-8`, `--yart-space-10`, `--yart-space-11`                                                                                                                                 |
| Font size | `--yart-font-size-sm`, `--yart-font-size-base`, `--yart-font-size-lg`, `--yart-font-size-xl`, `--yart-font-size-2xl`                                                                                                                                                                                                                       |
| Radius    | `--yart-radius-sm`, `--yart-radius-md`                                                                                                                                                                                                                                                                                                     |

The defaults live in `@layer yart`, so any unlayered rule overrides one without a specificity contest:

```css
:root {
  --yart-color-accent: #6d28d9;
}
```

## Light, dark and forced colors

Light and dark follow the page's `color-scheme`, set on the root or on any ancestor of the table. There is no attribute to set.

The package handles forced colors mode. Its remap sits outside the layer on `:root:root:root`, so it beats a `:root` override like the one above, or a themed one such as `:root[data-theme="dark"]`, whatever order the stylesheets load in. A host rule more specific than that, or an override set on an element below the root, still wins under forced colors, so a host that writes one should remap it too.

## Focus ring

The table draws no focus ring of its own and cancels none, so the browser's or the host's focus style applies. To draw the ring in the table's palette, use `--yart-color-focus-ring`.

## Sticky header

With the `stickyHeader` prop, on screens wider than 768px the header row sticks to the top of the window. A host with a fixed header or a dropdown that overlaps the table gives it a `z-index` of 1 or more. A host with a fixed header also sets `--yart-sticky-offset` to that header's height, such as `4rem`. Unset, it is zero. Inside a wrapper with `overflow: hidden`, `auto` or `scroll`, the header follows that wrapper instead of the window, so reset the offset on the wrapper with `--yart-sticky-offset: 0px`. Write zero with its unit, because a unitless `0` removes the room that keeps a focused control clear of the header. [Decision record 21](../adr/0021-sticky-header-on-wide-screens.md) has the reasoning.

## Menus above the table

The Filters, Sort and Columns menus open over the table at a `z-index` of 2, and the table sets no stacking context around them. A host dropdown or fixed header that has to cover an open menu needs a `z-index` of 3 or more. A wrapper with `overflow: hidden` cuts a menu off where the wrapper ends, which shows most when the table is short.

## Pinned first column

With the `pinFirstColumn` prop, at 768px and below the first visible column stays in view while the others scroll sideways. A host dropdown that overlaps the table needs a `z-index` of 1 or more there too. Content in another column with a `z-index` of 1 or more paints over the pinned cell in its row, and a menu that also covers the rows below needs 2 or more. When a control inside the table that overlaps the pinned column takes keyboard focus, even on purpose as in a menu that opens backward, the table scrolls back to move it clear. The column takes at most 45% of the table's visible width, and a single word wider than that breaks mid-word.
