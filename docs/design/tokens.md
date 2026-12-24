# Design tokens, version 1.1

Status: version 1.1, 2026-12-14 (DN-11; version 1 plus the fixes from six audits, see
"What changed"). This is the starting look and feel for
the design kit, not a final design: we tune it as real screens are designed (DN-12) and
built (DN-13). Change a token here first, then in code.

Source: the look-and-feel prototype, `src/routes/prototypes/-shell/stage.css` on the branch
`feat/dn-11-design-prototype` (dev only, never merged; run it with `vp dev`
at `/prototypes/shell`).
The prototype's pages, tabs and content are sample data; only its look is carried here.

## Rules

1. **shadcn first.** Every component is shadcn (Base UI flavour); behaviour comes from
   shadcn and Base UI, only the look is ours. Tokens use shadcn's variable names
   (`--background`, `--card`, `--primary` …) so DN-13 drops them into `app.css` with no
   translation. Our few extras are marked *ours*.
   For every new UI element, in this order: (a) a shadcn component, (b) a Base UI
   primitive, (c) only if neither has it, our own, built on Base UI parts where it can
   be. Keep their behaviour and which properties animate; the look is ours, through
   tokens, and so is the motion: the durations, curves and 0.97 press under Motion and
   States replace shadcn's timing and its `translate-y-px` press.
2. **One value per job.** Every value in the kit comes from a scale below. A value that
   fits no scale is either added here on purpose or not used.
3. **Both themes in one place, one switch.** Each colour is written once as
   `light-dark(day, night)`; shadcn's `.dark` block gets the night value. One toggle sets
   both `color-scheme` and the `.dark` class on `<html>` (in "system" mode it follows
   `prefers-color-scheme`), so `light-dark()` and shadcn's `dark:` classes always agree.
4. **Text on glass is allowed when it measures.** Glass is for surfaces (cards, bars,
   sheet, toast). Text may sit on glass when the pixel test (Contrast, below) passes as
   drawn over the wallpaper, and axe passes too. So no gradient sits behind text:
   light on a surface is drawn as an inset glow, never as a `background-image` gradient
   (axe cannot check text over a gradient). Every glass surface has a solid fallback (see
   Glass). Owner's decision, 2026-12-14; SPEC-foundation section 3 says the same.

## Colour

shadcn's word *accent* means a hover or selected surface, not the brand colour. Our
lilac is `--primary` (fills) and `--brand` (lilac text and icons).

| Token | Day | Night | Used for |
|---|---|---|---|
| `--background` | `#ebe3f3` | `#07070b` | Under the wallpaper; shown until its image arrives |
| `--foreground` | `#111216` | `#f6f6f8` | Headings, numbers, main text |
| `--card` | glass: `rgb(255 255 255 / 0.2)` | glass: `rgb(70 70 80 / 0.26)` | Content cards |
| `--card-foreground` | = foreground | = foreground | |
| `--popover` | = card glass | = card glass | Sheet, menus (a toast: `--glass-toast`) |
| `--popover-foreground` | = foreground | = foreground | |
| `--primary` | `#dccfff` + sheen (below) | `#cdbfff` | The one main action on a screen (Send). Not for states: see `--brand` |
| `--primary-foreground` | `#221846` | `#111216` | Its label |
| `--secondary` | `rgb(17 18 22 / 0.07)` | `rgb(255 255 255 / 0.1)` | Quiet buttons, secondary badges |
| `--secondary-foreground` | `#2e3038` | `#e4e5ea` | |
| `--muted` | = secondary | = secondary | Skeleton, subdued surfaces |
| `--muted-foreground` | `#2e3038` | `#e4e5ea` | Body, meta, descriptions, placeholders |
| `--accent` | `#ffffff` | `#4a4a58` | Selected tab tile (the lens), pressed and hovered rows. Flat: shadcn puts text on it (`text-accent-foreground`) |
| `--accent-foreground` | = brand | = brand | |
| `--destructive` | `#98201a` | `#ffb4ab` | Urgent and due badges (as text on a 16% tint), errors |
| `--destructive-foreground` *ours* | `#ffffff` | `#690005` | Text on a solid red fill (the tab count) |
| `--border` | `rgb(17 18 22 / 0.1)` | `rgb(255 255 255 / 0.1)` | Hairlines between rows (decoration, no contrast duty) |
| `--input` | `rgb(17 18 22 / 0.7)` | `rgb(255 255 255 / 0.4)` | Field edges, outline buttons and badges: any edge that shows where a control is (3:1) |
| `--ring` | `#64459c` | `#cdbfff` | Focus ring (2px, offset 2px) |
| `--ring-offset` *ours* | `#ffffff` | `#111216` | The solid band under the ring, so it never depends on the wallpaper |
| `--lens-sheen` *ours* | `inset 0 -18px 22px -12px rgb(236 228 250 / 0.9)` | `inset 0 18px 22px -12px rgb(255 255 255 / 0.16)` | The tab lens only, over `--accent`; icons on it, never text |
| `--brand` *ours* | `#64459c` | `#cdbfff` | Scores, chosen tab icon, empty-state icon, lilac text; and every state fill: switch's chosen side, progress, checkbox, slider, selected day |
| `--brand-foreground` *ours* | `#ffffff` | `#111216` | Text and icons on a `--brand` fill |
| `--chart-1…5` | not set yet | not set yet | Set when the first chart is designed |
| `--sidebar` | = glass-solid | = glass-solid | The wide menu's panel. Solid: it keeps the glass budget for the content |
| `--sidebar-accent` | `color-mix(in oklab, var(--brand) 16%, transparent)` | `color-mix(in oklab, var(--brand) 16%, transparent)` | The menu's row for the place you're at |
| `--sidebar-accent-foreground` | = brand | = brand | Its icon (its name stays `--foreground`) |
| other `--sidebar-…` | not set | not set | Nothing uses them |

**Primary sheen, day only** *ours*: the wallpaper's own pink, lilac and blue as inset light
over the `--primary` fill, not a gradient behind the label (rule 4):
`--primary-sheen: inset 0 12px 14px -10px rgb(255 255 255 / 0.6), inset 40px 0 30px -22px
#f7c9e6, inset -40px 0 30px -22px #c2dbff, inset 0 0 0 1px rgb(255 255 255 / 0.7)`. Only on
the one main action. At night the fill is flat `#cdbfff`.

**States use `--brand`.** The day `--primary` fill is 1.46:1 on white, too faint to show a
state, so a state fill (shadcn paints these with `bg-primary`) is `--brand` with
`--brand-foreground`: DN-13 points Switch, Progress, Slider, Checkbox, Calendar and the
toggle's chosen side at it.

**Tint rule:** a soft badge or icon tile is its colour at 16% over the surface
(`color-mix(in oklab, var(--brand) 16%, transparent)`, or `--destructive`), text in that
same colour. Never `--primary`: by day its text on its own tint is at most 1.4:1. That is
shadcn's own soft badge, in our colours. One exception, the destructive button: its tint
is mixed into `--glass-solid` (`color-mix(in oklab, var(--destructive) 16%,
var(--glass-solid))`, 24% on hover), so it is opaque and its label holds 4.5:1 on any
surface. A see-through 24% hover tint on the lilac page measured 4.37:1 (DN-13 T4).
Another, an icon tile in a dialog over the scrim: the glass behind it is greyer there, and
a `--brand` icon on a see-through tint measured 2.7:1 by day (DN-13 T8). So its tint is
mixed into `--glass-solid` like the destructive button's, and the icon stays `--brand`,
as on every other icon tile (owner, DN-13 T9; the dialog test holds it at 4.5:1 in both
themes).

**`--input` is an edge, not a fill.** shadcn's nova style also uses `--input` as a fill
(the switch's unchecked track, disabled fields, night field and outline-button
backgrounds at `/20`–`/80`). At edge strength those fills are too heavy. DN-13 points
field backgrounds at `--field` *ours* (below), every other `bg-input` fill at `--muted`,
and keeps `border-input` where nova has it. The switch has a transparent border in nova,
so its `--muted` track would have no edge (1.16:1): DN-13 gives the switch
`border-input`, and the unchecked side's thumb `--muted-foreground`, as nova's
`--background` measured 1.1:1 on the track by day. Nova's outline button (by day) and outline badge (both themes) use
`border-border`, the 0.1 hairline that fails 3:1: DN-13 makes them `border-input` in
both themes.

## Glass *ours*

| Token | Day | Night |
|---|---|---|
| `--glass` | `rgb(255 255 255 / 0.2)` | `rgb(70 70 80 / 0.26)` |
| `--glass-solid` | `#ffffff` | `#1c1d22` |
| `--glass-toast` | `rgb(255 255 255 / 0.6)` | `rgb(28 29 34 / 0.6)` |
| `--glass-blur` | `44px` | `44px` |
| `--glass-saturate` | `1.7` | `1.7` |
| `--glass-sheen` | `inset 14px 18px 40px -26px rgb(255 255 255 / 0.55)` (light from the top left) | same, `0.12` |
| `--glass-edge` | inset rims: top `0.9`, left `0.45`, all round `0.5` white | `0.3`, `0.12`, `0.12` white |
| `--shadow-lift` | `0 12px 30px -16px rgb(20 22 30 / 0.14)` | `… rgb(0 0 0 / 0.4)` |
| `--scrim` | `rgb(8 8 14 / 0.34)` | `rgb(0 0 0 / 0.6)` |
| `--field` | `rgb(255 255 255 / 0.66)` | `rgb(255 255 255 / 0.07)` |

A glass surface is `--glass` + blur and saturate + `--glass-sheen`, `--glass-edge` and
`--shadow-lift` as one box-shadow.

The scrim is darker at night (owner, DN-13 T9): 0.34 barely dimmed the dark page. By day
it stays 0.34: 0.45 greyed the sheet's glass and its text fell to 4.48:1.

A toast is mostly solid (accessibility audit, DN-13 T9): it lands on whatever is at the
bottom of the page. On `--glass`, its text at night over a primary button measured 1.94:1
at worst; on `--glass-toast` 4.53:1, over a slab of `--primary` taller than any button.

**The wallpaper** (owner 2026-12-15: still, no WebGL) is the prototype's shaders drawn
once into WebP by `scripts/wallpaper/render.ts`: Pearl by day, the black pearl by night,
each at a portrait size (1290 × 2796, a large phone at 3x) and a landscape one
(2560 × 1440), about 30 KiB each. The shader scales its pattern to the screen's short
side, so each shape is drawn at its own size instead of being cropped from the other.
`body::before` shows the one for the theme and the screen's shape, fixed, `cover`, over
`--background`; only that one downloads on a visit. Vite fingerprints them (cached for a
year) and the service worker precaches all four (about 113 KiB, once per new image), so
the wallpaper is there offline and when the theme or the screen turns. Measured in DN-13 T5: it is
not the LCP element and doesn't delay it, and it needs no shader compile (the prototype's
WebGL took 124–193 ms on the main thread). Decoded, the portrait image holds about 14 MB
of memory, close to the prototype's 12.5 MB drawing buffer.

The blur is part of the contrast: at 44px the wallpaper becomes soft glows, so no thin
bright line sits behind a letter.

**shadcn's surfaces need the glass utility.** `--card` and `--popover` are see-through, but
shadcn's Card, Popover, DropdownMenu, Select, Dialog, Sheet, Drawer and Toast only paint
`bg-card` / `bg-popover`. DN-13 adds a `glass` utility (blur, saturate, sheen, edge, lift)
to each of them when restyling, or text would sit on the unblurred wallpaper.

**Glass budget** (measured: scrolling Today cost the GPU 8.8–10.4 ms a frame with glass,
3.3 ms without; a 120 Hz frame is 8.3 ms). At most 6 glass surfaces on screen at rest. A
part inside a glass surface (a row, a field, a badge) is never glass itself: it uses
`--field`, `--secondary` or a tint. An overlay may cover glass. Blur 44px and saturate 1.7
stay: 16–24px saved under 2 ms. Check on the phone with `?fps=1` at 120 Hz and with
battery saver on.

Glass falls back to `--glass-solid` (blur off) when:

- the browser has no `backdrop-filter`;
- `prefers-contrast: more` (also: `--muted-foreground` and `--secondary-foreground`
  become `--foreground`, and the edge is a 2px `--foreground` line, drawn inset so
  nothing moves);
- `prefers-reduced-transparency: reduce` (added in DN-13; not in the prototype);
- the "Solid surfaces" switch is on (owner 2026-12-15: the low-power trigger is this
  switch only; the web has no battery-saver signal). It sets `data-surfaces="solid"` on
  `<html>`; Settings gets it in DN-22, the kit has it until then.

The `glass` utility in `app.css` does all of this. The sheen and edge are its inset
shadow and the lift its depth, in Tailwind's own shadow slots: a ring draws around them,
and `shadow-md` / `shadow-lg` replace only the depth (cards keep `--shadow-lift`,
overlays take `shadow-lg`). Under more contrast the sheen and edge become the 2px
`--foreground` line, whatever the depth. Don't put `inset-shadow-*` on glass: it would
replace the sheen and edge. Under
forced colours glass is solid `Canvas`, blur and wallpaper off (a chosen theme can differ
from the system's colours: its see-through glass left the system's edges at 2.1:1), and
shadows are dropped, so it keeps a 1px `CanvasText` outline, inset.
Tests: `src/styles/glass.browser.test.ts`.

## Type

One family: **Hanken Grotesk** (variable), then `ui-sans-serif, system-ui, sans-serif`.
Three weights: 400, 500, 650. Figures are tabular and lining everywhere
(`font-variant-numeric: tabular-nums lining-nums`).

| Role | Size / line | Weight | Tracking | Used for |
|---|---|---|---|---|
| `display` | 44 / 1.05 | 650 | −0.03em | The one big number on a screen (earnings) |
| `title` | 28 / 1.1 | 650 | −0.03em | Scores, a screen's win state ("All clear") |
| `heading` | 17 / 1.3 | 650 | −0.012em | Card and row headings |
| `body` | 16 / 1.5 | 400 | 0 | Text, fields |
| `body-strong` | 16 / 1.5 | 500 | 0 | A row's lead line (subject) |
| `label` | 15 / 1 | 650 | 0 | Buttons, switch |
| `meta` | 13 / 1.4 | 500 | +0.01em | Counts above groups, names, captions |
| `badge` | 11 / 1 | 650 | +0.01em | Badges, the tab count |

Never below 11px; body never below 16px (it also stops the phone zooming into fields).
shadcn's input and textarea drop to 14px on wide screens (`md:text-sm`), and its select
trigger, native select and combobox are `text-sm` at every width: DN-13 sets all of
them to 16px.
Running text stops at 65 characters a line (`max-width: 65ch`).
A row's description shows whole (shadcn cuts it at two lines): cut it only in a row that
opens a page with the full text.

## Shape

shadcn's scale from `--radius: 1rem` (16px):

| Token | Value | Used for |
|---|---|---|
| `--radius-sm` | 9.6px | Skeleton number blocks, a row's image (Item media) |
| `--radius-md` | 12.8px | Icon tiles (empty state, dialog) |
| `--radius-lg` | 16px | Fields, a row standing alone (its hover and press fill) |
| `--radius-xl` | 22.4px | Cards, toasts |
| `--radius-2xl` | 28.8px | The sheet (floats 8px in from the edges) |
| `--radius-3xl`, `-4xl` | 35.2, 41.6px | Not used |
| full (`9999px`, round) | | Buttons, badges, the switch, the tab bar and tabs, round icon buttons, skeleton lines |

Rows in a grouped panel reach its edges (gap 0), so they are square and the panel's `xl`
clips the first and last (DN-13 T9, on `/dev/kit`).

Nested corners stay concentric where a shape sits close inside another (gap 8px or less,
like the tab inside the tab bar): inner radius = outer radius − the gap. Shapes further in
(a field in the sheet) keep their own radius. shadcn's base-nova style rounds buttons and
popovers with `rounded-lg`: DN-13 makes buttons full and popovers `xl`.

## Space and size

Tailwind's `--spacing: 4px`. Allowed steps: **2, 4, 6, 8, 12, 16, 20, 24, 32, 48** px
(2 and 6 only for small inner gaps: badge rows, icon to label). The steps are for gaps
and padding. The sizes in the table below (18, 22, 52, 58, 60 …) are fixed component
sizes, not steps.

| What | Value |
|---|---|
| Page side margin | 16 + safe area |
| Gap between cards | 12 |
| Card padding | 16 |
| Row padding inside a grouped card | 16 top and bottom (was 14) |
| Touch target | at least 44, normally 48 (buttons, round buttons, fields) |
| Button next to text in a row | Its slot takes `shrink-0`: a button label wraps when it must (a long one on a narrow screen), so in a slot that can shrink even "Send draft" goes to 2 lines. Labels have spaces: an email address as a label would spill out |
| Top row | 48 high, its top at max(12, safe area + 8); from 1024px at 16 + safe area, level with the menu. It leaves and comes back with the scroll |
| Tab bar | 60 high (tabs 58 × 52 inside a 4px rim), its bottom at max(16, safe area + 4). With large text or zoom the tabs get narrower, so all five stay on the screen |
| Zoom | Off for fingers inside the app (`touch-action`, the owner's wish); pages outside the frame keep it. So every screen must work at 200% text |
| Badge / tab count | 22 / 18 high |
| Icons | Phosphor, regular (filled for the tab or menu row you're at). Only regular is in the build, and filled for the icons of those places (`FILLED` in `scripts/lib/icon-weights.ts`). 16 next to meta and in badges, 20 in a button with a label, 24 in an icon-only button and in rows, 26 in tabs |

## States

shadcn's state classes stay unless a row says otherwise; these are the values behind
them.

| State | Look |
|---|---|
| Hover (`@media (hover: hover)` only) | Surfaces, ghost and outline buttons: `--accent` (nova uses `bg-muted`, and `bg-input/50` for the outline button at night). Filled buttons: the fill at 90% (nova uses `/80`). The secondary button's fill is already see-through (7% / 10%), so 90% of it would not show: it keeps nova's darker mix, 5% `--foreground`, in oklab like our other mixes. Destructive button: its tint at 24% (Colour, tint rule). Link badges: underlined, not darker (a 24% lilac tint measured 4.29:1 by day) |
| Pressed | Scale 0.97, `--duration-fast`, `--ease-out` |
| Focus | 2px `outline` in `--ring`, offset 2px, over a 2px `--ring-offset` band. An outline, not shadcn's `ring` box-shadow, so it survives forced colors. DN-13 replaces every nova focus ring, whatever its variant (`focus-visible:`, `data-focus-visible:`, `focus-within:`, `has-focus:`, `has-[:focus-visible]`): `ring-3 ring-ring/50 border-ring` becomes `outline-solid outline-2 outline-offset-2 outline-ring ring-2 ring-ring-offset`, every class with that same variant. `outline-solid` is needed because nova's base classes set `outline-none`, which stays. The band is `ring-2`: Tailwind draws the ring on top of the control's own shadow, so the glass edge stays. `--ring-offset` goes in `@theme inline` as `--color-ring-offset`; `ring-(--ring-offset)` would set the ring's width, not its colour. Nova's `aria-invalid:ring-3` stays a ring, in `--destructive`. Rows that reach a grouped card's edges (`ItemGroup flush`) draw it inside instead, outline offset −4px over an inset band: the card clips what overflows its corners |
| Disabled | Opacity 0.5, no pointer events (shadcn's own), however it is disabled: natively, by its fieldset, or through Base UI (`data-disabled`). A button that loads keeps focus (`focusableWhenDisabled`, so `aria-disabled`) and is drawn whole while it holds the keyboard's focus, so its focus outline stays full strength |
| Invalid (`aria-invalid`) | Edge `--destructive` at full strength in both themes (nova's half strength at night measured 1.5:1 against its own ring on the switch), plus the error text below the field (shadcn's own). On buttons, nova's invalid ring is dropped while the control has focus (`aria-invalid:not-focus-visible:`): it came later in the CSS and turned the focus band into a 20% red haze. Badges have no ring, so their invalid look is the red edge alone |
| Selected | Needs 3:1 against its neighbour, or a second cue: the tab's lens is 1.2:1, so its icon also turns filled; the switch's chosen side is `--brand` (5.9:1 by day) |

Under `forced-colors`, controls get a transparent border so they keep an edge, and
selected states use `SelectedItem`; words on that fill take
`forced-color-adjust-none`, or Chrome paints a box in the page's colour behind them (the
chosen theme's name measured 1:1). Under `prefers-contrast: more`, control edges become
2px in `--foreground` (every button too, except the link button, which is underlined
instead), and the chosen tab's pill turns solid `--foreground` with the
glass-solid colour on it. 2px, not 1.5px: Chrome draws a border at whole CSS pixels, even
at pixel density 2, so 1.5px came out as the usual 1px (measured in DN-13 T4). Badges get
no edge, even as links: their text already holds 4.5:1, and the edge is for things you
press, toggle or type in.

## Depth and layers

| Token | Value | Used for |
|---|---|---|
| `shadow-sm` | `--glass-edge` only | Controls on glass |
| `shadow-md` | `--shadow-lift` | Cards, the bars |
| `shadow-lg` | `0 24px 60px -24px var(--shadow-color)` | Sheet, toast, menus and popovers. Nova gives most popups `shadow-md` (context menu and menubar are already `shadow-lg`): DN-13 moves them all to `shadow-lg`. New, not in the prototype |

`--shadow-color` *ours* is `--shadow-lift`'s colour: `rgb(20 22 30 / 0.14)` by day,
`rgb(0 0 0 / 0.4)` at night. `shadow-xl` is not used: nova's chart tooltip has it, and
DN-13 makes it `shadow-lg`.

Layers (z-index): content 0, top row and tab bar 10, the Refresh circle 20, overlay and sheet 50 (shadcn's
`z-50`), toast 60. The wallpaper is a fixed layer (`body::before`) under everything.

## Layout

Phone first. Below 1024px: one column (max 560px wide, centred), the top row and the tab
bar. From 1024px (`lg`): Columns (screens.md §1). A menu replaces the tab bar, 72px of
icons and from 1280px (`xl`) 248px with names; the main column is 600px and starts at the
same x on every screen. The breakpoints are in rem, so large text keeps the phone's layout
longer. Bars reserve their space, so a focused control is never under one: toasts and
the tab bar with `scroll-padding-bottom`, the top row (on a screen that has one) with a
`scroll-margin-top` on what has focus, except its own controls.

Toasts reserve theirs with `--toast-room` (104px + safe area for one line; more while a
taller toast or a stack is open): the page's `scroll-padding-bottom`, and padding at the
end of every page that shows toasts, so the last control can scroll clear of them. On a
page with the tab bar they rest 12px above it (`--toast-bottom`), not 16px from the
edge, and the reserved space grows with that; from 1024px it's 16px again. While
a sheet or dialog is open, toasts rest at the top of the screen, clear of its buttons, and
are swiped up. That follows the scrim: a new modal names its own
`data-slot="<component>-overlay"`, as shadcn does. A sheet as tall as the screen still
gets a toast over its top edge, and a sheet without a scrim (`Drawer` with `modal={false}`
or `"trap-focus"`) gets toasts over its buttons: none uses it, and one that does moves
them first.

A toast with an action (`actionProps`) has no timer: it stays until it is closed (WCAG
2.2.1). The action of a promise's loading toast (Cancel) goes when the promise settles.
When a toast closes with focus inside, focus returns to where it was; when that control is
gone, to the open sheet or dialog, else to `<main>`. An action whose row comes back should
focus that row itself.

## Small things

`::selection` is `--brand` at 24%, `caret-color` and `accent-color` are `--brand`, and
`scrollbar-color` is `--input` on transparent.

## Motion

Two curves, four durations. Colour and opacity changes use plain `ease`.

| Token | Value | Used for |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Press feedback, things arriving, fades |
| `--ease-drawer` | `cubic-bezier(0.32, 0.72, 0, 1)` | Things moving across the screen: sheet, tab lens, rows folding |
| `--duration-fast` | 150ms | Press (scale 0.97), small state changes |
| `--duration-base` | 200ms | Fades, the top row settling, closing things |
| `--duration-move` | 300ms | The tab lens and switch, rows folding away, a screen going back, the Refresh circle coming and leaving |
| `--duration-slow` | 450ms | Sheet and toast arriving, a deeper screen sliding in, content after the skeleton |
| stagger | 0, 50, 90, 120, 140ms | Cards arriving one after another |
| skeleton pulse | 2s, `cubic-bezier(0.4, 0, 0.6, 1)` | shadcn's `animate-pulse` |

Closing is faster than opening. Under `prefers-reduced-motion: reduce` nothing moves:
things fade (opacity and colour only), and a sheet still follows a finger. (The prototype
still animates the toast's height and the progress bar's fill under reduced motion; DN-13
does not copy that.)

## What changed from the prototype

Merged so every value sits on a scale. The colour and light changes are in the
prototype and measured; the rest are applied in DN-13 and checked there by eye.

| Was | Now | Why |
|---|---|---|
| Day lilac ink `#6b4aa8` | `#64459c` | A lilac badge on day glass measured 4.20:1; now 4.51:1 at worst |
| Two reds: `--red #d32f2f` (count) and `--warn #b3261e` | one `--destructive` per theme (`#98201a` / `#ffb4ab`) + `--destructive-foreground` | One red; a red badge on day glass measured 3.99:1, now 4.87:1 at worst. The count at night becomes light red with dark text |
| Toast curve `cubic-bezier(0.22, 1, 0.36, 1)` | `--ease-out` | Near identical to the press curve |
| Durations 120, 140, 180, 220, 250, 260, 280, 320, 420, 460, 500ms | 150, 200, 300, 450ms | Four steps |
| Empty-state title 24 / 1.15, score 28 / 1 | `title`, 28 / 1.1 | One role for both; 24 was on no scale |
| Press scale 0.94, 0.96, 0.97 | 0.97 | One press |
| Lead line weight 550, badge weight 700 | 500, 650 | Three weights |
| Radii 3, 4, 6, 9, 10, 14, 16, 22, 28, 32px | the shadcn scale above | One scale from `--radius` |
| Card padding 14/16, row padding 14 | 16 | 14 is off the 4px grid |
| *Version 1.1:* `--input` 0.3 / 0.32 | 0.7 / 0.4 | Field edges measured 1.2–1.9:1 against the sheet; now 3.6 / 3.2:1 |
| *1.1:* field edge `--field-edge` (0.1 / 0.12) | `--input` | One control edge |
| *1.1:* switch's chosen side = Send's lilac sheen | `--brand` + `--brand-foreground` by day | Measured 1.05–1.34:1 against the other side; now 5.9:1 |
| *1.1:* card, Send and lens sheens as gradients | inset light (box-shadow) | axe returned about 30 "incomplete" per screen, all from gradients behind text; now 0 |

## Contrast, measured

**How:** the kit is drawn at the phone's size (400 × 869, density 2) in both themes, on
glass and solid, each card at the top, the middle and the bottom of the screen. For each
text line and icon all text is hidden, then its colour is compared with every background
pixel under it; the worst one counts. Floors are WCAG 2.2 AA: 4.5:1 for text, 3:1 for
large text (24px+, or 18.66px+ bold), icons and control edges. Nothing in the tables is
below its floor.

`pnpm test:browser` runs this check in CI next to axe, at one position per component
(`CONSTRAINTS.md`). axe ignores `backdrop-filter` and doesn't see the wallpaper, so on
glass it checks the token blend over `--background`; the pixel test is what proves text on
glass.

**To measure again, use a graphics card** (Chromium with `--use-angle=vulkan
--ignore-gpu-blocklist`). Without one, as in CI and by default, Chromium at density 2 lets
sharp wallpaper lines through the blur: a red badge at night read 3.88:1 there and 5.90:1
as drawn with the right blur. The test keeps running without one: every tight pair read
lower that way, never higher, and an emulated graphics card made the suite so slow that
tests ran out of time.

**Tightest:** the lilac badge on day glass. Moved over the whole wallpaper it is 4.54:1 at
worst on the phone and 4.51:1 on a laptop (1280 × 800 and 1920 × 1080). Any change to
`--brand`, the tint, the day glass or the day wallpaper needs this measured again.

The tab lens (prototype) is 1.22 / 1.02 against the bar, so the chosen tab is also shown by
its filled icon.

### Token pairs on solid colours (exact)

| Pair | Day | Night |
|---|---|---|
| foreground on glass-solid | 18.72 | 15.59 |
| muted-foreground on glass-solid | 13.16 | 13.37 |
| brand on glass-solid | 7.31 | 10.01 |
| destructive on glass-solid | 8.21 | 9.91 |
| primary-foreground on primary | 11.20 (as drawn, inset light included) | 11.13 |
| destructive-foreground on destructive | 8.21 | 7.72 |
| brand-foreground on brand | 7.31 | 11.13 |
| ring on ring-offset | 7.31 | 11.13 |
| foreground on background | 14.99 | 18.63 |
| brand (accent-foreground) on accent | 7.31 | 5.18 |
| brand on the lens with `--lens-sheen` (icons only, 3:1 floor) | 6.07–7.31 | 3.32–5.18 |

### As drawn, worst pixel

**The kit** (`/dev/kit`), measured in DN-13 T10. Glass is over the wallpaper, solid is the
"Solid surfaces" fallback.

| Text or icon | On | Floor | Day, glass | Day, solid | Night, glass | Night, solid |
|---|---|---|---|---|---|---|
| page title | card | 4.5:1 | 14.68 | 18.72 | 11.60 | 14.17 |
| heading | card | 4.5:1 | 14.58 | 18.72 | 11.72 | 14.17 |
| meta (a card's description) | card | 4.5:1 | 10.18 | 13.16 | 10.52 | 12.93 |
| field label | card | 4.5:1 | 6.47 | 8.21 | 9.95 | 9.69 |
| field hint | card | 4.5:1 | 10.22 | 13.16 | 11.99 | 12.93 |
| segment, chosen | card | 4.5:1 | 7.31 | 7.31 | 11.13 | 11.13 |
| segment | card | 4.5:1 | 17.23 | 18.72 | 11.73 | 12.73 |
| primary button | card | 4.5:1 | 11.10 | 11.10 | 11.13 | 11.13 |
| outline button | card | 4.5:1 | 14.99 | 14.99 | 10.52 | 11.51 |
| secondary button | card | 4.5:1 | 9.13 | 11.35 | 8.71 | 9.87 |
| ghost button | card | 4.5:1 | 14.88 | 18.72 | 16.06 | 15.59 |
| destructive button | card | 4.5:1 | 6.26 | 6.26 | 7.30 | 7.30 |
| link button | card | 4.5:1 | 5.75 | 7.31 | 9.04 | 10.01 |
| badge default | card | 4.5:1 | 4.57 | 5.70 | 6.17 | 6.83 |
| badge secondary | card | 4.5:1 | 8.82 | 11.35 | 10.18 | 9.87 |
| badge destructive | card | 4.5:1 | 4.91 | 6.17 | 7.09 | 6.93 |
| badge outline | card | 4.5:1 | 14.81 | 18.72 | 14.38 | 15.59 |
| field error | card | 4.5:1 | 6.40 | 8.21 | 8.56 | 9.58 |
| field text | card | 4.5:1 | 17.16 | 18.72 | 10.89 | 12.73 |
| placeholder | card | 4.5:1 | 12.06 | 13.16 | 9.84 | 10.92 |
| row title | card | 4.5:1 | 14.69 | 18.72 | 15.80 | 15.24 |
| row text | card | 4.5:1 | 10.37 | 13.16 | 13.37 | 13.08 |
| row icon | card | 3:1 | 14.74 | 18.72 | 16.11 | 15.24 |
| spinner | card | 3:1 | 15.83 | 18.72 | 14.00 | 15.06 |
| empty title | card | 3:1 | 14.54 | 18.72 | 15.43 | 15.59 |
| empty description | card | 4.5:1 | 10.24 | 13.16 | 12.69 | 13.37 |
| empty-state icon | card | 3:1 | 4.57 | 5.70 | 6.50 | 6.93 |
| alert title | card | 4.5:1 | 18.72 | 18.72 | 15.59 | 15.59 |
| alert text | card | 4.5:1 | 13.16 | 13.16 | 13.37 | 13.37 |
| error alert title | card | 4.5:1 | 8.21 | 8.21 | 9.91 | 9.91 |
| error alert text | card | 4.5:1 | 13.16 | 13.16 | 13.37 | 13.37 |
| title | sheet | 4.5:1 | 9.39 | 18.72 | 15.19 | 14.90 |
| meta | sheet | 4.5:1 | 6.31 | 13.16 | 12.76 | 12.93 |
| field label | sheet | 4.5:1 | 8.84 | 18.72 | 14.77 | 15.06 |
| field text | sheet | 4.5:1 | 14.51 | 18.72 | 12.20 | 12.73 |
| primary button | sheet | 4.5:1 | 11.20 | – | 11.13 | – |
| outline button | sheet | 4.5:1 | 14.99 | 14.99 | 12.68 | 11.51 |
| title | dialog | 4.5:1 | 8.76 | 18.72 | 15.86 | 15.59 |
| meta | dialog | 4.5:1 | 6.36 | 13.16 | 13.51 | 13.37 |
| icon | dialog | 3:1 | 5.65 | 5.65 | 7.38 | 7.38 |
| outline button | dialog | 4.5:1 | 14.99 | 14.99 | 11.85 | 11.51 |
| destructive button | dialog | 4.5:1 | 6.26 | 6.26 | 7.30 | 7.30 |
| title | toast | 4.5:1 | 16.99 | 18.72 | 15.33 | 14.89 |
| action | toast | 4.5:1 | 14.99 | 14.99 | 12.78 | 11.35 |

**Controls** (non-text, floor 3:1), each edge against what is just outside it:

| Control | Day, glass | Day, solid | Night, glass | Night, solid |
|---|---|---|---|---|
| edge of segmented control | 5.81 | 7.01 | 4.16 | 4.33 |
| edge of field | 5.73 | 7.01 | 4.15 | 4.24 |
| edge of outline button | 6.19 | 6.90 | 3.84 | 3.77 |
| edge of invalid field | 4.58 | 5.73 | 3.32 | 3.58 |
| edge of switch, off | 6.77 | 7.45 | 4.51 | 4.62 |
| edge of switch, on | 6.16 | 7.31 | 9.64 | 10.01 |
| progress: fill against track | 4.97 | 6.30 | 7.98 | 7.39 |
| edge of field on the sheet | 3.47 | 6.90 | 4.21 | 4.24 |

An invalid field's edge is read against its own red ring, the harder case. Moved over the
whole laptop wallpaper at night it dips to 2.80:1 in 2 of 45 places; against the card past
the ring, which is what shows where the field is, it is never under 6.36:1.

**Not built yet**, from the prototype (version 1.1); each is measured again when its
component is:

| Text or icon | On | Floor | Day, glass | Day, solid | Night, glass | Night, solid |
|---|---|---|---|---|---|---|
| hero number | card | 3:1 | 14.08 | 18.72 | 14.73 | 15.59 |
| lead | card | 4.5:1 | 14.61 | 18.72 | 12.55 | 15.59 |
| score number | card | 3:1 | 5.43 | 7.31 | 8.49 | 10.01 |
| icon | round button | 3:1 | 14.73 | 18.72 | 14.20 | 15.59 |
| icon | search field | 3:1 | 11.28 | – | 12.79 | – |
| placeholder | search field | 4.5:1 | 11.47 | – | 9.23 | – |
| count badge | tab bar | 4.5:1 | 8.21 | 8.21 | 7.46 | 7.72 |
| icon | tab bar | 3:1 | 14.45 | 18.72 | 12.32 | 15.59 |
| icon, chosen tab | tab bar | 3:1 | 7.15 | 13.88 | 4.86 | 15.59 |
| icon | toast | 3:1 | 6.21 | – | 7.73 | – |
