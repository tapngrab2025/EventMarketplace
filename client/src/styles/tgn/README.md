# Tap Grab Now public-site styles

The public pages (home, events, products, cart, account…) use the design from `tabgrabnow/`.
The admin, vendor and organizer dashboards keep Tailwind/shadcn.

| File | What it is |
|---|---|
| `style.css`, `mediaqueries.css` | **Generated.** The design CSS with every rule scoped under `.tgn`. Do not edit by hand. |
| `base.css` | Hand-written replacements for the few Bootstrap pieces the design uses (container, visually-hidden, mobile menu). |
| `fontawesome/` | Font Awesome Free 6 (icons in the design), copied from `tabgrabnow/assets/vendor`. |
| `fonts/`, `images/` | Fonts and the footer pattern referenced from `style.css`. |
| `index.css` | Imports all of the above; imported once by `PublicLayout`. |

## Regenerating after the design CSS changes

```
node scripts/scope-tgn-css.cjs . tabgrabnow/assets/css/style.css client/src/styles/tgn/style.css
node scripts/scope-tgn-css.cjs . tabgrabnow/assets/css/mediaqueries.css client/src/styles/tgn/mediaqueries.css
```

The script:

- prefixes every selector with `.tgn ` (`body` becomes `.tgn`, `html` becomes `html.tgn-html`);
- renames design classes that are also Tailwind utilities: `container` → `tgn-container`,
  `collapse` → `tgn-collapse`, `prose` → `tgn-prose`. Use the new names in JSX;
- rewrites font and image `url()`s to this folder.

Anything rendered in a portal (dialogs, the mobile menu) must carry the `tgn` class itself.

## Before launch

`fonts/MDNichrome-Bold.woff` is the **trial / personal-use** file of MD Nichrome (the design's own
comment says so). Replace it with a licensed web font before going live.
