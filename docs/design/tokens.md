# Design tokens, version 1

Status: version 1, 2026-12-14 (DN-11). This is the starting look and feel for
the design kit, not a final design: we tune it as real screens are designed (DN-12) and
built (DN-13). Change a token here first, then in code.

Source: the look-and-feel prototype at `/prototypes/shell` (dev only, `-shell/stage.css`).
The prototype's pages, tabs and content are sample data; only its look is carried here.

## Rules

1. **shadcn first.** Every component is shadcn (Base UI flavour); behaviour comes from
   shadcn and Base UI, only the look is ours. Tokens use shadcn's variable names
   (`--background`, `--card`, `--primary` …) so DN-13 drops them into `app.css` with no
   translation. Our few extras are marked *ours*.
   For every new UI element, in this order: (a) a shadcn component, (b) a Base UI
   primitive, (c) only if neither has it, our own, built on Base UI parts where it can
   be. Keep their behaviour and animation; change only the look, through tokens.
2. **One value per job.** Every value in the kit comes from a scale below. A value that
   fits no scale is either added here on purpose or not used.
3. **Both themes in one place.** Each colour is written once as
   `light-dark(day, night)`; shadcn's `.dark` block gets the night value.
4. **Text stands on measurable surfaces.** Glass is for surfaces (cards, bars, sheet,
   toast). Text on glass must pass when measured as drawn over the moving wallpaper, and
   every glass surface has a solid fallback (see Glass).

## Colour

shadcn's word *accent* means a hover or selected surface, not the brand colour. Our
lilac is `--primary` (fills) and `--brand` (lilac text and icons).

| Token | Day | Night | Used for |
|---|---|---|---|
| `--background` | `#ebe3f3` | `#07070b` | Under the wallpaper; all there is without WebGL |
| `--foreground` | `#111216` | `#f6f6f8` | Headings, numbers, main text |
| `--card` | glass: `rgb(255 255 255 / 0.2)` | glass: `rgb(70 70 80 / 0.26)` | Content cards |
| `--card-foreground` | = foreground | = foreground | |
| `--popover` | = card glass | = card glass | Sheet, toast, menus |
| `--popover-foreground` | = foreground | = foreground | |
| `--primary` | `#dccfff` + sheen (below) | `#cdbfff` | The one main action (Send), chosen switch side |
| `--primary-foreground` | `#221846` | `#111216` | Its label |
| `--secondary` | `rgb(17 18 22 / 0.07)` | `rgb(255 255 255 / 0.1)` | Quiet buttons, secondary badges |
| `--secondary-foreground` | `#2e3038` | `#e4e5ea` | |
| `--muted` | = secondary | = secondary | Skeleton, subdued surfaces |
| `--muted-foreground` | `#2e3038` | `#e4e5ea` | Body, meta, descriptions, placeholders |
| `--accent` | `#ffffff` lens | `#4a4a58` lens | Selected tab tile, pressed and hovered rows |
| `--accent-foreground` | = brand | = brand | |
| `--destructive` | `#98201a` | `#ffb4ab` | Urgent and due badges (as text on a 16% tint), errors |
| `--destructive-foreground` *ours* | `#ffffff` | `#690005` | Text on a solid red fill (the tab count) |
| `--border` | `rgb(17 18 22 / 0.1)` | `rgb(255 255 255 / 0.1)` | Hairlines between rows, field edges |
| `--input` | `rgb(17 18 22 / 0.3)` | `rgb(255 255 255 / 0.32)` | Outline badges, control outlines |
| `--ring` | `#64459c` | `#cdbfff` | Focus ring (2px, offset 2px) |
| `--ring-offset` *ours* | `#ffffff` | `#111216` | The solid band under the ring, so it never depends on the wallpaper |
| `--brand` *ours* | `#64459c` | `#cdbfff` | Scores, chosen tab icon, empty-state icon, lilac text |
| `--chart-1…5` | not set yet | not set yet | Set when the first chart is designed |
| `--sidebar…` | not set yet | not set yet | Set when the desktop rail is designed (DN-12) |

**Primary sheen, day only** *ours*: `--primary-sheen: linear-gradient(115deg, #f7c9e6,
#d9ccff 50%, #c2dbff)`, the wallpaper's own pink, lilac and blue. `--primary` is its solid
fallback. At night the fill is flat `#cdbfff`.

**Tint rule:** a soft badge or icon tile is its colour at 16% over the surface
(`color-mix(in oklab, var(--primary-or-destructive) 16%, transparent)`), text in the full
colour. That is shadcn's own soft badge, in our colours.

## Glass *ours*

| Token | Day | Night |
|---|---|---|
| `--glass` | `rgb(255 255 255 / 0.2)` | `rgb(70 70 80 / 0.26)` |
| `--glass-solid` | `#ffffff` | `#1c1d22` |
| `--glass-blur` | `44px` | `44px` |
| `--glass-saturate` | `1.7` | `1.7` |
| `--glass-sheen` | `linear-gradient(160deg, rgb(255 255 255 / 0.3), transparent 45%)` | same, `0.08` |
| `--glass-edge` | inset rims: top `0.9`, left `0.45`, all round `0.5` white | `0.3`, `0.12`, `0.12` white |
| `--shadow-lift` | `0 12px 30px -16px rgb(20 22 30 / 0.14)` | `… rgb(0 0 0 / 0.4)` |
| `--scrim` | `rgb(8 8 14 / 0.34)` | same |
| `--field` | `rgb(255 255 255 / 0.66)` | `rgb(255 255 255 / 0.07)` |

The blur is part of the contrast: at 44px the wallpaper becomes soft glows, so no thin
bright line sits behind a letter. Glass falls back to `--glass-solid` (blur off) when:

- the browser has no `backdrop-filter`;
- `prefers-contrast: more` (also: text becomes `--foreground`, edges a 1.5px
  `--foreground` line);
- `prefers-reduced-transparency: reduce` (**not in the prototype yet**: DN-13 adds it).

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

## Shape

shadcn's scale from `--radius: 1rem` (16px):

| Token | Value | Used for |
|---|---|---|
| `--radius-sm` | 9.6px | Skeleton number blocks |
| `--radius-md` | 12.8px | Icon tiles (empty state) |
| `--radius-lg` | 16px | Fields |
| `--radius-xl` | 22.4px | Cards, toasts |
| `--radius-2xl` | 28.8px | The sheet (floats 8px in from the edges) |
| full (`9999px`, round) | | Buttons, badges, the switch, the tab bar and tabs, round icon buttons, skeleton lines |

Nested corners stay concentric: inner radius = outer radius − the gap between them.

## Space and size

Tailwind's `--spacing: 4px`. Allowed steps: **2, 4, 6, 8, 12, 16, 20, 24, 32, 48** px
(2 and 6 only for small inner gaps: badge rows, icon to label).

| What | Value |
|---|---|
| Page side margin | 16 + safe area |
| Gap between cards | 12 |
| Card padding | 16 |
| Row padding inside a grouped card | 16 top and bottom (was 14) |
| Touch target | at least 44, normally 48 (buttons, round buttons, fields) |
| Top row | 48 high, its top at max(12, safe area + 8) |
| Tab bar | 60 high (tabs 58 × 52 inside a 4px rim), its bottom at max(16, safe area + 4) |
| Badge / tab count | 22 / 18 high |
| Icons | Phosphor; 24 in buttons, 26 in tabs; regular, filled for the chosen tab |

## Motion

Two curves, four durations. Colour and opacity changes use plain `ease`.

| Token | Value | Used for |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Press feedback, things arriving, fades |
| `--ease-drawer` | `cubic-bezier(0.32, 0.72, 0, 1)` | Things moving across the screen: sheet, tab lens, rows folding |
| `--duration-fast` | 150ms | Press (scale 0.97), small state changes |
| `--duration-base` | 200ms | Fades, the top row settling, closing things |
| `--duration-move` | 300ms | The tab lens and switch, rows folding away |
| `--duration-slow` | 450ms | Sheet and toast arriving, content after the skeleton |
| stagger | 0, 50, 90, 120, 140ms | Cards arriving one after another |
| skeleton pulse | 2s, `cubic-bezier(0.4, 0, 0.6, 1)` | shadcn's `animate-pulse` |

Closing is faster than opening. Under `prefers-reduced-motion: reduce` nothing moves:
things fade (opacity and colour only), and a sheet still follows a finger.

## What changed from the prototype

Merged so every value sits on a scale. The two colour changes are already in the
prototype and measured; the rest are applied in DN-13 and checked there by eye.

| Was | Now | Why |
|---|---|---|
| Day lilac ink `#6b4aa8` | `#64459c` | A lilac badge on day glass measured 4.20:1; now 4.59:1 |
| Two reds: `--red #d32f2f` (count) and `--warn #b3261e` | one `--destructive` per theme (`#98201a` / `#ffb4ab`) + `--destructive-foreground` | One red; a red badge on day glass measured 3.99:1, now 4.91:1. The count at night becomes light red with dark text |
| Toast curve `cubic-bezier(0.22, 1, 0.36, 1)` | `--ease-out` | Near identical to the press curve |
| Durations 120, 140, 180, 220, 240, 260, 280, 320, 420, 460, 500ms | 150, 200, 300, 450ms | Four steps |
| Empty-state title 24px | `title`, 28px | 24 was on no scale |
| Lead line weight 550, badge weight 700 | 500, 650 | Three weights |
| Radii 3, 4, 6, 9, 10, 14, 16, 22, 28, 32px | the shadcn scale above | One scale from `--radius` |
| Card padding 14/16, row padding 14 | 16 | 14 is off the 4px grid |

## Contrast, measured

**How:** Playwright drew the prototype at the phone's size (400 × 869, DPR 2) in both
themes: Today at the top over three wallpaper frames, scrolled three ways, each tab's top
row, the sheet open, a toast, the all-clear state, and `prefers-contrast: more` (the
solid fallback). For each visible text line and icon it hid all text, then took the worst
contrast between the text's colour and every background pixel under it that the eye can
see (pixels under the sheet, the toast or the bars are skipped). Floors are WCAG 2.2 AA:
4.5:1 for text, 3:1 for large text (24px+, or 18.66px+ bold) and icons. 88 pairs, 0 below
their floor. DN-13 repeats this method as a browser test against `/dev/kit`, next to
axe.

Tightest: a lilac badge on day glass (4.59:1). Any change to `--brand`, the tint or the
day glass needs this re-measured.

### Token pairs on solid colours (exact)

| Pair | Day | Night |
|---|---|---|
| foreground on glass-solid | 18.72 | 15.59 |
| muted-foreground on glass-solid | 13.16 | 13.37 |
| brand on glass-solid | 7.31 | 10.01 |
| destructive on glass-solid | 8.21 | 9.91 |
| primary-foreground on primary | 11.20 (sheen stops 11.23–11.55) | 11.13 |
| destructive-foreground on destructive | 8.21 | 7.72 |
| ring on ring-offset | 7.31 | 11.13 |
| foreground on background | 14.99 | 18.63 |
| brand on accent (lens) | 7.31 | 5.18 |

### As drawn, worst pixel

#### Day (light)

| Text or icon | On | Floor | Glass, worst | Solid, worst |
|---|---|---|---|---|
| badge default | card | 4.5:1 | 4.59 | – |
| badge destructive | card | 4.5:1 | 4.91 | 6.17 |
| badge outline | card | 4.5:1 | 10.29 | 13.16 |
| badge secondary | card | 4.5:1 | 8.92 | 11.35 |
| body | card | 4.5:1 | 9.79 | 18.72 |
| empty description | card | 4.5:1 | 10.26 | – |
| empty title | card | 3:1 | 14.59 | – |
| empty-state icon | card | 3:1 | 4.63 | – |
| heading | card | 4.5:1 | 14.70 | 18.72 |
| hero number | card | 3:1 | 14.08 | 18.72 |
| lead | card | 4.5:1 | 14.70 | 18.72 |
| meta | card | 4.5:1 | 9.91 | 18.72 |
| primary button label | card | 4.5:1 | 10.82 | 10.82 |
| score number | card | 3:1 | 5.43 | 7.31 |
| icon | round button | 3:1 | 14.53 | 18.72 |
| icon | search field | 3:1 | 11.35 | – |
| placeholder | search field | 4.5:1 | 11.58 | – |
| field text | sheet | 4.5:1 | 14.55 | – |
| heading | sheet | 4.5:1 | 9.65 | – |
| icon | sheet | 3:1 | 9.42 | – |
| meta | sheet | 4.5:1 | 5.87 | – |
| primary button label | sheet | 4.5:1 | 10.83 | – |
| switch label | switch | 4.5:1 | 11.16 | – |
| switch label, chosen | switch | 4.5:1 | 10.93 | – |
| count badge | tab bar | 4.5:1 | 8.21 | 8.21 |
| icon | tab bar | 3:1 | 14.45 | 18.72 |
| icon, chosen tab | tab bar | 3:1 | 6.42 | 18.72 |
| icon | toast | 3:1 | 6.27 | – |
| toast action | toast | 4.5:1 | 6.00 | – |
| toast title | toast | 4.5:1 | 15.26 | – |

#### Night (dark)

| Text or icon | On | Floor | Glass, worst | Solid, worst |
|---|---|---|---|---|
| badge default | card | 4.5:1 | 7.11 | – |
| badge destructive | card | 4.5:1 | 6.32 | 6.93 |
| badge outline | card | 4.5:1 | 11.87 | 13.37 |
| badge secondary | card | 4.5:1 | 8.54 | 9.87 |
| body | card | 4.5:1 | 11.54 | 15.59 |
| empty description | card | 4.5:1 | 13.07 | – |
| empty title | card | 3:1 | 15.67 | – |
| empty-state icon | card | 3:1 | 6.32 | – |
| heading | card | 4.5:1 | 11.98 | 15.59 |
| hero number | card | 3:1 | 13.30 | 15.59 |
| lead | card | 4.5:1 | 12.55 | 15.59 |
| meta | card | 4.5:1 | 10.64 | 15.59 |
| primary button label | card | 4.5:1 | 11.13 | 11.13 |
| score number | card | 3:1 | 8.68 | 10.01 |
| icon | round button | 3:1 | 14.00 | 15.59 |
| icon | search field | 3:1 | 11.97 | – |
| placeholder | search field | 4.5:1 | 9.74 | – |
| field text | sheet | 4.5:1 | 7.59 | – |
| heading | sheet | 4.5:1 | 11.91 | – |
| icon | sheet | 3:1 | 12.71 | – |
| meta | sheet | 4.5:1 | 7.80 | – |
| primary button label | sheet | 4.5:1 | 11.13 | – |
| switch label | switch | 4.5:1 | 9.74 | – |
| switch label, chosen | switch | 4.5:1 | 11.13 | – |
| count badge | tab bar | 4.5:1 | 7.46 | 7.72 |
| icon | tab bar | 3:1 | 10.31 | 15.59 |
| icon, chosen tab | tab bar | 3:1 | 3.80 | 15.59 |
| icon | toast | 3:1 | 7.17 | – |
| toast action | toast | 4.5:1 | 9.20 | – |
| toast title | toast | 4.5:1 | 11.91 | – |
