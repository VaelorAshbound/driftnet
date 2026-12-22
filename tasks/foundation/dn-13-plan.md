# DN-13 plan: the design system in code

Source spec: `SPEC-foundation.md` §3 (Design system). Tokens: `docs/design/tokens.md`
v1.1. Screens: `docs/design/screens.md`. Work item: `wi show DN-13` (its log holds the
eleven audit findings from DN-11, referred to below as A1–A11).

Status: done 2026-12-22 (approved by the owner 2026-12-15).

## What DN-13 delivers

The approved tokens in Tailwind v4, the shadcn (Base UI) components foundation's screens
use, restyled to the tokens, glass with its fallbacks, and `/dev/kit` showing every
component and state. Tests in a real browser run axe (0 violations, 0 incomplete) and the
worst-pixel contrast test in both themes, in CI.

Not in DN-13: the app shell, tab bar and side rail (DN-14), screens (DN-17 on), charts
(DN-25 sets `--chart-*`).

## Decisions

- **Components, only what foundation's screens need** (from `screens.md`): Button,
  Badge, Card, Field + Label, Input, Textarea, a code field (the sign-in code: one
  Input, not Input OTP, ADR 0003), Native Select, Switch (native
  `<input type="checkbox" switch>`, ADR 0003), Item (rows),
  Separator, Skeleton, Empty, Spinner, Progress (the cost cap), Alert (offline and error
  banners), Drawer (the edit sheet), Alert Dialog (confirmations), Toast. Rule 1 of the
  tokens: shadcn first, then Base UI, then ours. Ours: the glass utility, the wallpaper,
  the theme switch.
- **shadcn by hand.** `components.json` written by hand (base-nova, Base UI, Phosphor),
  each component added with the CLI and then restyled per the tokens' rules (focus as an
  outline, press 0.97, `--brand` for states, 16px text in fields, `border-input` edges,
  full-round buttons, `shadow-lg` popups, glass on every surface).
- **Tests in a real browser.** A Vitest browser project (Playwright, Chromium) renders the
  components with the app CSS loaded, runs axe in light and dark, and runs the pixel test
  (screenshot decoded in the page, no new image library). It runs in `check:full` (CI),
  not in `check:task` (too slow for the 90 s budget).
- **Theme:** system by default; a switch sets `color-scheme` and `.dark` together before
  the first paint, from a nonced script (the CSP allows no inline script otherwise).
- **CSP risk:** our CSP blocks `style="…"` attributes in server-rendered HTML. Base UI
  positions popups with inline styles, set on the client (allowed). Each component's test
  renders it server-side once and checks the HTML has no `style` attribute.
- **Theme colour changes:** the page background becomes `#ebe3f3` / `#07070b`, so
  `src/lib/brand.ts`, the manifest and `e2e/install.spec.ts` move with it.

## Tasks

Each task: test first, `pnpm check:task` green, one or more small commits. A PR every
2–3 tasks (the 1000-line PR limit). Hours are agent working time.

### PR 1: Ground (about 5 h)

- [x] **T1 Tokens in CSS (2 h).** Tailwind v4 with `@tailwindcss/vite`; `src/styles/app.css`
  holds every token from `tokens.md` (colours as `light-dark()` plus the `.dark` block,
  type roles, radius, spacing, motion, shadows, glass, small things), replacing
  `base.css`. Hanken Grotesk self-hosted, preloaded, with a metric-matched fallback (A5).
  Theme colour follows. *Done when:* a unit test reads every token from the built CSS and
  matches `tokens.md`; build, size-limit, Lighthouse 100/100/100 and the install e2e pass.
  *Done 2026-12-15:* `src/styles/tokens.test.ts` reads `tokens.md` and `app.css` (the
  source; the install e2e checks the built page's colours); size 112 kB of 160; Lighthouse
  100/100/100 (SEO 54: the app is noindex); all 114 e2e pass. The build no longer inlines
  assets as `data:` URLs, which the CSP blocks (`assetsInlineLimit: 0`).
- [x] **T2 Theme switch (1 h).** System, light, dark; stored on the device; applied before
  paint. *Done when:* unit tests cover the three modes; an e2e loads each with no flash
  of the wrong theme and no CSP report.
  *Done 2026-12-15:* `src/lib/theme.ts` (28 unit tests, 100% covered) and
  `e2e/theme.spec.ts` (6 tests × 2 devices: the class is set when `<body>` is parsed, no
  CSP report, no console error, the status-bar colour, live system and other-tab
  changes). The visible switch control comes with the components (T4 on) and `/dev/kit`.
- [x] **T3 Browser test harness (2 h).** Vitest browser project; helpers `axeBoth(el)`
  and `worstContrast(el)`, proven on a plain token pair with a known ratio from
  `tokens.md`. *Done when:* the helper reproduces two measured ratios within 0.05, and a
  deliberately failing pair fails.
  *Done 2026-12-15:* `pnpm test:browser` (`vitest.browser.config.ts`, Chromium at
  400 × 869, DPR 2, the app CSS and font); helpers in `test/browser/harness.ts`. Three
  token pairs reproduce `tokens.md` within 0.05 in both themes; #8a8a8a on white measures
  3.45 and is an axe violation; a night-only failure is caught at night; a gradient is
  reported as needing review. 10 tests, 3 s. Joins `check:full` in T10.

**Checkpoint 1:** owner looks at a page with the new type and colours (5 min). *Approved 2026-12-15.*

### PR 2: Components, part 1 (about 7 h)

- [x] **T4 shadcn setup, Button and Badge (2 h).** First, the pixel test measures only
  where text is drawn, not the element's border (review of PR 1, 2026-12-15).
  `components.json`, `cn()`, Phosphor.
  Every Button and Badge variant restyled. *Done when:* each variant × state (rest,
  hover, focus, pressed) passes axe and the pixel test in both themes, and disabled
  passes axe (WCAG 1.4.3 exempts disabled controls from contrast, and the pixel test
  refuses faded text); keyboard focus shows the outline in forced colours.
  *Done 2026-12-15:* 51/51 browser tests (Button: 6 variants × rest, hover, focus,
  pressed, on the page and on solid glass; disabled; Badge: 6 variants as links × rest,
  hover, focus, on a card and on solid glass), forced-colours focus for both, server
  render with no `style`. Two token changes: more-contrast edges 2px (Chrome can't draw
  1.5px), and the destructive button's tint is mixed into solid glass (the see-through hover
  tint measured 4.37:1 on the page).
- [x] **T5 Glass, Card and the wallpaper (2.5 h).** The `glass` utility; solid fallback
  without `backdrop-filter`, under `prefers-contrast: more`, under
  `prefers-reduced-transparency`, and when the "Solid surfaces" switch is on (the
  low-power trigger, owner 2026-12-15: the switch only). The wallpaper is a still image
  (owner 2026-12-15), one per theme, rendered from the prototype's colours, small and
  cached. *Done when:* card text passes the pixel test over the wallpaper in both
  themes, glass and solid. Then a web-performance audit of a page with glass and the
  wallpaper on the phone's size (GPU cost of the 44px blur, scroll, image weight).
  *Done 2026-12-15:* wallpaper (4 WebP, 26–31 KiB, `body::before`), the `glass` utility
  with its four solid fallbacks (`data-surfaces="solid"` is the switch's hook; its
  control comes with `/dev/kit` in T9 and Settings in DN-22), and the glass Card: text
  4.5:1 or better over the wallpaper in both themes, glass and solid. Audit (Chrome,
  400 × 869 at 2x, CPU 4x slower, 16 cards, 5 on screen): scrolling 60 fps with glass
  and with solid, 0 frames over 20 ms; LCP is text, the wallpaper isn't on its path;
  only the image for the theme and shape downloads. A desktop GPU can't measure the
  blur's cost on the phone: that stays the owner's `?fps=1` check at checkpoint 3.
- [x] **T6 Fields (2 h).** Field, Label, Input, Textarea, the code field (was Input OTP),
  Native Select, Switch.
  *Done when:* each state (empty, filled, focus, invalid) passes axe and the pixel test,
  and disabled passes axe (WCAG 1.4.3 exempts it; nova fades it, and the pixel test
  refuses faded text); field edges measure 3:1; all text is 16px at every width.
  *Done 2026-12-15:* all of it, on glass over the wallpaper, solid glass and the page,
  in both themes (browser tests 278). Field edges are measured by `edgeContrast`
  (harness, new). The code is one Input (`code-input.tsx`), not Input OTP, and the
  Switch is the native checkbox with `role="switch"` (ADR 0003: both shadcn parts put
  style attributes in server HTML, which the CSP blocks). oxlint's
  `role-has-required-aria-props` is off for `switch.tsx` only (owner, a false
  positive). Not done: wiring each field's description and error to its control with
  `aria-describedby` belongs to the forms (DN-17); checkpoint 2's audit checks it.
  For checkpoint 2, as there is no Safari here: the Switch's thumb and 44px tap area in
  Safari (both are pseudo-elements on an input; on a Mac a mouse click in the outer 6px
  may not count), code autofill on the phone, and typing over
  a digit in a full code with the phone's keyboard (a keyboard that composes digits may
  still push out the last one).

**Checkpoint 2:** owner tries the controls on the phone (10 min). Before it, a full
accessibility audit of the controls (keyboard, focus, screen reader, labels, errors).
A first `/dev/kit` holds T4 to T6's controls for both (T9 completes it). Audit done
2026-12-16: 0 critical, 2 serious, 3 moderate, 3 minor. Fixed, except that errors keep
the alert role by default (a form with several errors turns it off itself). Not tested:
a real screen reader, Safari, Windows High Contrast.
*Passed 2026-12-19* (owner, Brave on Android and Firefox on a laptop): Switch, typing,
typing over a digit, pasting, the keyboard's code suggestion and a wrong then right code
all work. Only remark: a select's open list is the browser's own (Firefox: a plain
system list; Android: its own sheet, dark when the phone is, whatever the page theme).
Accepted: the owner keeps the theme on Auto. The styleable select
(`appearance: base-select`) is left out: Firefox doesn't support it, and in the
owner's browsers it changes nothing they see.
For DN-17: after a refused code, focus and select the field, and give the error a new
`key` per attempt, as `/dev/kit` does.

### PR 3: Components, part 2 (about 4.5 h)

- [x] **T7 Rows and feedback (1.5 h).** Item, Separator, Skeleton, Empty, Spinner,
  Progress, Alert. *Done when:* each passes axe and the pixel test; loading announces
  its arrival (A9); a short button label in Item's and Alert's action slot stays on one
  line beside long text at 320px (the slot takes `shrink-0`, tokens.md).
  *Result (2026-12-19):* all seven built, each with server tests (no `style`
  attribute) and browser tests (axe and contrast in both themes); every rule was
  broken once to see its test fail. A9: `LoadingStatus`, an `<output>` that stays
  mounted and changes its words. Progress is ours on the native `<progress>`
  (Base UI's writes `style` attributes; ADR 0003, addendum). Alert's action takes
  its own grid column (shadcn's corner action ran under long text); `polite`
  makes it a status for the offline bar. Item's focus outline is drawn at once:
  `transition-colors` faded its colour in. Two PRs: rows (Skeleton, Separator,
  Progress, Spinner, Item) and feedback (Empty, Alert), stacked. Left for T9, from
  the review: rows in a grouped card sit about 81px apart (group gap, separator
  margin, row padding), where screens.md's More panel reads as rows split by
  hairlines; and a row's radius (`lg`, the field radius, inside an `xl` card) and
  Item's image media (`sm`, the skeleton number radius) need a line in tokens.md.
  Settle both on `/dev/kit` beside the DN-11 prototype.
- [x] **T8 Overlays (3 h).** Drawer, Alert Dialog, Toast, on glass with `shadow-lg`.
  *Done when:* an e2e Tab cycle never leaves the open sheet (A1); Escape and the scrim
  close it and focus returns to the opener; under reduced motion nothing moves.
  *Result (2026-12-19):* all three restyled from shadcn, each with server tests and
  browser tests (axe and contrast in both themes); every rule was broken once to see
  its test fail. The Tab cycle runs as a browser test (Playwright's Chromium, real key
  events), not in `e2e/`: no page shows an overlay before T9, and the kit's e2e
  covers it there. Sheet: floats 8px in, 450ms on the drawer curve, closes in 200ms,
  only fades under reduced motion. Alert Dialog: a tap outside does nothing; focus
  starts on Cancel; shadcn's `animate-in` classes did nothing (no tw-animate-css), so
  Base UI's starting and ending styles drive it; its icon is `--foreground` on the
  tint (a `--brand` icon measured 2.7:1 over the scrim; tokens.md). Toast: z 60,
  Base UI's polite region, close button exposed to screen readers (Base UI hid it).
  On the server an open overlay renders nothing; Base UI's backdrop and toast alone
  write `style` attributes, so they stay inside their portals. Review fixes: each
  overlay keeps an edge in forced colours (`outline-none` had removed the glass's
  outline); the reduced-motion tests check position, not just which properties
  transition (a jump has no transition); a swipe under reduced motion fades where
  the finger let go; the Toast takes the kit's focus ring and keeps clear of the
  phone's safe areas; the Alert Dialog scrolls inside a short screen. Three stacked
  PRs: Drawer (about 710 lines with the shared test helpers), Alert Dialog (about
  560), Toast (about 620).

### PR 4: The kit and the gates (about 3.5 h)

- [x] **T9 `/dev/kit` (1.5 h).** Every component and state, both themes, glass and solid,
  a theme switch as a segmented control, **Auto · Day · Night** (checkpoint 2: a select's
  open list is the browser's, and "Same as the phone" reads wrong on a laptop; three
  choices fit one row), which calls `setTheme(…, () => wallpaperDecoded(window))` so the crossfade
  ends on the new wallpaper, and the Solid surfaces switch (`data-surfaces="solid"`). Dev only. *Done when:* the route is a 404 in the build and an e2e finds
  no kit code in the built files; an e2e Tab cycle on the kit's sheet never leaves it
  (A1, from T8); a toast clears the tab bar on a phone (the toast sits 1rem above the
  safe area, the tab bar is not drawn yet). Decide there: the dialog icon's colour
  (`--foreground` on the tint now, or a `--brand` icon on a tint mixed into solid glass).
  *Done 2026-12-22* (PRs #63 to #69): the A1 Tab cycle is a browser test, not an e2e, as
  the kit isn't in the build the e2e runs on. The toast against the tab bar moves to
  DN-14, which draws the tab bar. The dialog icon is `--brand` on a tint mixed into solid
  glass. The kit's browser test changes the theme without its crossfade: Chrome 159
  closes a tab when a view transition starts inside an iframe while anything animates
  (gotchas). Owner's phone check by touch: good. Escape in a toast also closing the sheet
  behind it is DN-36.
- [x] **T10 Gates in CI (2 h).** The browser project joins `check:full`; a new
  `CONSTRAINTS.md` row for the pixel test (a tightening, in its own commit); `tokens.md`
  re-measured as drawn. *Done when:* CI fails on a planted low-contrast token and on an
  axe violation, and passes on main.
  *Done 2026-12-22* (PR #70): CI passes in about 6 minutes. A throwaway PR (#71) with a
  pale lilac and a button without a name failed on both. The kit's text check covers
  solid cards too. CI installs Chromium without apt's extra fonts (a slow mirror once
  used up the job's 10 minutes), with a 90 s limit and three tries. Measured again, every pair holds its floor; the lilac badge
  on day glass is the tightest (4.51:1 on a laptop). Chromium without a graphics card
  blurs glass wrongly at density 2, so the numbers in `tokens.md` come from one with it.

**Checkpoint 3 (DN-13 done):** owner compares `/dev/kit` to the DN-11 prototype on the
phone, then merge. Also on the laptop in Firefox: the progress bar (its
`::-moz-progress-bar` fill is only tested in Chromium).
*Passed 2026-12-22:* the owner compared both pages on the phone, scrolled the kit, and
checked the bar in Firefox: "Good".

Total: about 19.5 hours of work, 4 PRs, 3 short owner checks.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Base UI or a shadcn component writes `style="…"` server-side | Blocked by the CSP in production | Server-render test per component (above) |
| Glass is too heavy on the phone's GPU | Dropped frames | Glass budget (6 at rest) asserted in the kit; check `?fps=1` at 120 Hz on the phone at checkpoint 3. The still wallpaper removes the WebGL cost (audit A4) |
| Browser tests slow CI | 10-minute budget | One Chromium, components in one page per theme; measure in T3 |
| shadcn's base-nova classes change upstream | Restyle drifts | Pin the CLI version; diff on update |

## Decided by the owner (2026-12-15)

1. **Low-power trigger:** only a "Solid surfaces" switch (Settings, DN-22; in the kit
   until then). It does not turn on by itself. Separately, as `tokens.md` already says,
   the phone's own "reduce transparency" and "more contrast" settings make glass solid:
   those are accessibility settings, not power saving.
2. **Wallpaper:** a still image, as it looked in the prototype. No WebGL. `SPEC-foundation`
   §3 and `tokens.md` say "moving wallpaper": updated in T5.
