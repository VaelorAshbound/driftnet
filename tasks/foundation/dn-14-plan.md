# DN-14 plan: the app shell

Source spec: `SPEC-foundation.md` §2 (App shell). Design: `docs/design/screens.md` §1,
`docs/design/tokens.md` (Layout, Motion, Depth). Work item: `wi show DN-14`. Prototype to
match: `/prototypes/frame` on the unmerged branch `feat/dn-12-screen-prototypes`.

Status: approved by the owner 2026-12-22 ("Go"), exception W4 included.

## What DN-14 delivers

The frame every later screen lives in: five tabs, More and its five pages, the phone's
tab bar, the desktop's Columns menu, one top bar for the pages under More, designed
empty, not-found and error screens, the "update ready" prompt, and the two gestures.

Not in DN-14, and where it goes instead:

| Left out | Comes with |
|---|---|
| Sign-in guard: until then anyone who opens the app sees the empty screens. They hold no data | DN-17 |
| Offline bar, reading offline, writes switched off | DN-26 |
| Counts on Approve and Inbox; the values on More's rows (gap S1) | the modules that own them |
| Today's real content; Add, Search, Filter, Hold in the top row | the modules that own them. No button is shown before it works |
| TanStack Query | DN-15 on: the shell loads no data |

## Decisions

- **Every screen is a real route.** `/` is Today (the installed app starts there), then
  `/leads`, `/approve`, `/inbox`, `/deals`, `/more` and `/more/settings`, `/more/devices`,
  `/more/notifications`, `/more/jobs`, `/more/costs`. A pathless layout, `_app`, holds the
  frame. `/dev/*` and `/spike/push` stay outside it and keep their plain page edges.
- **The prototype's page stack (`useSubPage`) isn't needed.** It existed because the
  prototype had no routes. Each page names itself and its parent. The back arrow is a link
  to the parent; when the page before is that parent it goes back instead, so the phone's
  own back button never walks through the same page twice.
- **The five pages under More open and say what will be there,** as the empty tabs do.
  Each later task fills its page. "Coming" stays for Proof pages and Public audit only.
- **Focus:** after a client navigation, the router's `onRendered` event moves focus to
  `<main>` (named by its `h1`) on a tab, and to the `h1` in the bar on a page under More.
  Never on the first load.
- **404 at any depth keeps the frame,** with no tab chosen. The error card replaces only
  the screen that failed; a crash of the frame itself falls back to a page without it.
- **The error report comes from the error card, not `defaultOnCatch`:** the router gives
  that callback only the error, while the card knows which route it stands in.
  `ClientErrorReport` gets an optional `routeId` (additive). The answer's `x-request-id`
  is the id the card shows, so the id on the screen finds the log line.
- **The top bar hides with the scroll without writing a style on every scroll event**
  (17–26 ms of paint in the DN-11 audit): its place is written only when the direction
  changes, and the browser scrolls it natively in between. If a trace shows that isn't
  smooth, it becomes a class that slides it in and out. (It is: at 4x CPU slowdown 516
  scroll events made 6 writes, longest task 7.6 ms.)
- **Gestures are primitives, in `/dev/kit` until a screen needs them.** No screen has
  anything to refresh or a card to approve yet. Each comes with its visible button.

## Tasks

Test first, `pnpm check:task` green, small commits. Minutes are the agent's working time,
test runs included. PRs are stacked and stay under 1000 lines.

### PR 1: Plan and the approved exception (10 min)

- [x] **T0.** This plan, DN-13's closing notes, and exception W4 (below).
  First and on its own, so no later branch carries a change to `CONSTRAINTS.md`.

### PR 2: The frame on the phone (50 min)

Three stacked PRs, as one would be over 1000 lines: the frame, tabs and 404 (T1a), the
pages under More (T1b), the tab bar (T2).

- [x] **T1 Routes and frame (30 min).** The `_app` layout and all eleven routes; skip
  link, one `nav`, one `main`, one `h1`; a title per screen; focus on navigation; page
  edges and safe areas; the empty screens; today's placeholder home page goes.
  *Done when:* e2e on both devices opens every route with its title, landmarks and no CSP
  report; focus lands as decided above, forward and back; axe is clean on every route in
  both themes; no sideways scroll at 360 px with a 60-letter unbroken word in the title.
- [x] **T2 Tab bar (20 min).** Glass capsule, 58 × 52 tabs, the sliding lens with the
  filled icon, `aria-current="page"`; tapping the tab you're on scrolls to the top; toasts
  and focused controls stay clear of it. *Done when:* measured sizes and places equal
  `tokens.md` at 400 and 360 px, with and without safe areas; the lens doesn't move under
  reduced motion; contrast as drawn passes over the wallpaper in both themes, glass and
  solid, and in forced colours; the last control on a long page can scroll above the bar.

**Checkpoint 1:** owner taps through the tabs on the phone (5 min). Passed 2026-12-22
("Looks good").

### PR 3: Desktop and More (50 min)

- [x] **T3 Columns menu (25 min).** From 1024px: the solid menu panel, 600px main column,
  the side column's space. Sets the `--sidebar…` tokens. *Done when:* the main column
  starts at the same x on every route at 1024, 1279, 1280 and 1920 px; at 1024–1279 the
  menu is 72px of icons that keep their names; tab bar and menu are never both in the
  accessibility tree; every row works by keyboard; toasts go back to 16px from the edge
  where the tab bar is hidden (`--toast-bottom` in `app.css` only asks if it exists).
- [x] **T4 More and the top bar (25 min).** The hub (Account, Engine, Coming later), the
  "← Jobs" bar, the back rule, hiding with the scroll. *Done when:* the arrow is named
  "Back to More"; going in and out leaves no doubled history entry; focus in the bar
  always brings it back into view; a trace shows no scroll frame over 16 ms at 4x CPU
  slowdown.

### PR 4: When things go wrong, and updates (50 min)

- [x] **T5 Not found and error (30 min).** Both screens as designed; Retry runs the
  screen's loader again and, where the page never hydrated, is a plain link that reloads;
  the report with the route id. *Done when:* a browser test breaks a real screen and the
  server's log has `client.error.reported` with that route id and the id shown on the
  card; the card never shows the error's text; an unknown path at the top and under
  `/more/` both show the frame, status 404 and "Go to Today". No deploy before this:
  until then an error inside the frame has no page edges and no `#main`.
- [x] **T6 Update prompt (20 min).** Promised in ADR 0002: when a new version waits, a
  toast "A new version is ready" with Update. It never reloads by itself.
  *Done when:* an e2e with two builds of the worker shows the toast, updates once on a
  tap, doesn't loop, and an ignored toast changes nothing. The toaster loads by itself,
  after the page: in the first load it measured 157-160 kB of the 160 allowed.

### PR 5: What the owner asked for on the phone (about 2 h)

The first look at the shell on the phone, 2026-12-23: "Looks good", and four wishes. The
fourth is the icon (DN-42, an item of its own). This replaces the first version of T7.

- [x] **T7a No browser menu on a long press (10 min).** Holding a finger on the app's own
  links (tabs, More's rows, the arrow, buttons that are links) opens nothing, and letting go
  opens nothing by accident. The mouse's right click stays, and so does holding on links to
  other sites, phone numbers, addresses and text you may want to copy. *Done when:* a browser
  test holds real touch points on each kind and sees no menu and no navigation; a right click
  still has its menu. Built with the menu's own event instead of touch points, which open no
  menu in a test: **the real finger is T8's, and the owner's.**
- [x] **T7b Going deeper slides (60 min).** Today → More → Jobs: the new page comes in from
  the right over the old one, which moves left by a tenth of the way (40px at 400px wide)
  in the same time, without dimming: measured on the owner's screenshots of Instagram, twice
  10.0%. Back plays it the other way (the arrow, the phone's back). Tabs stay instant. The wallpaper, the tab bar and
  the menu stay still. The pages are glass, so the old one is cut off where the new one
  begins. Nothing waits for it: a tap during it goes on at once. None under reduced motion,
  from 1024px (the menu shows where you are), or when the browser already showed one
  (`hasUAVisualTransition`). The page hears of a back swipe only when it is over, so the
  slide can't follow the finger. First a trial: glass must keep its blur while it moves; if
  a view transition's pictures lose it, the pages move themselves. *Done when:* direction,
  distance and stillness are measured in a browser test; focus, scroll and history are as
  before; a trace at 4x CPU slowdown shows no frame over 16 ms after the first; the owner has
  felt it on the phone ("Looks good to me", 2026-12-23). In the trace one or two frames of 43
  took 18 to 26 ms, near the start; the phone doesn't show it.
- [x] **T7c The app's own pull to refresh (45 min).** On the five tabs (built: on every
  screen in the frame, or More and its pages would have none at all). The browser's goes
  (`overscroll-behavior`), in the same PR: an installed app has no other way to reload. A
  glass circle follows the finger with growing resistance, says when letting go is enough,
  and turns while it works. It runs the screen's loaders again and looks for a new version
  (`foundation/ui/update.ts`); offline it says so. Only from the top of the page, one finger,
  mostly downwards; never over an open sheet. There is a way without the gesture (WCAG
  2.5.1): a Refresh button for the keyboard and a screen reader. *Done when:* the logic is
  unit tested, browser tests drive real touch input, normal scrolling is never blocked, and
  the browser's own circle doesn't come.

- [x] **T7d Swiping between the tabs (60 min).** The owner's wish of 2026-12-23, as in
  Instagram: the page follows the finger, in the order of the tabs, with the next one beside
  it, and the lens in the tab bar moves along. Letting go past half way, or a quick flick,
  changes the tab; otherwise it goes back. Before Today and after Deals it resists. Tapping a
  tab stays instant. Off on More and the pages under it, from 1024px and over an open sheet;
  the edges of the screen stay Android's (back). *Done when:* the logic is unit tested; browser
  tests drive real touch input; scrolling up and down and pull to refresh are never taken over;
  focus, title and history are as after a tap; a trace at 4x CPU slowdown shows no frame over
  16 ms after the first; the owner has felt it on the phone. Built 2026-12-23
  (docs/adr/0005, #96), live and felt on the phone the same day.

Moved: swiping a card away came with this task as a part for later. It goes to the Approve
module, with the first card there is to swipe, where it can be tried on something real. What a
swipe on a card does next to T7d (move the card, or change the tab) is **open**: the owner
decides it there.

### PR 6: Screen reader and audits (1 h 15 min)

- [x] **T8 Screen reader (30 min at most, setup included).** One run, by the agent:
  TalkBack with Chrome in an Android emulator on the laptop, its speech read from the
  verbose log. The walk: the five tabs, More, a page under it and back, the 404 page and
  the error card. If TalkBack isn't talking after 15 minutes, Orca in a container (driven
  by Guidepup) does the same walk instead, and the owner hears that TalkBack wasn't run.
  *Done when:* each screen is announced by its name, the chosen tab as current, the arrow
  as "Back to More", focus lands where the plan puts it; real problems are fixed, small
  ones filed in `wi`. Ran on GitHub's computers instead of the laptop (heat), with an
  Android 16 and Chrome 133. Small things and what wasn't heard: DN-44.
- [x] **T9 Audits (45 min).** Web-performance audit of the built shell (`cloudflare:web-perf`) and an
  accessibility audit by a separate agent.
  Findings fixed, or filed in `wi`. *Done when:* `pnpm check:full` is green, Lighthouse
  100/100/100, JS per route is recorded against the 160 kB limit, and the shell has been
  compared with the prototype at 360, 400, 1024 and 1280 px.

**Checkpoint 2 (DN-14 done):** owner compares the shell with the prototype on the phone and
the laptop (10 min). *Passed 2026-12-23: "Good".*

Total: about 4 h 30 min of agent time, plus about 6 minutes of CI for each PR. Owner: about
20 minutes.

## Tests that change

- `e2e/a11y.spec.ts`: every new route joins its list. The home page's title becomes
  "Today · Driftnet", and the 404 link becomes "Go to Today".
- `e2e/safe-area.spec.ts` checks the plain page's 8px edges on `/` and `/dev/device`. `/`
  leaves that list, as the shell has its own edges; T1 and T2 check those against the same
  phone insets, so no side goes unchecked.
- `not-found.test.tsx` and `route-error.test.tsx`: exception W4, below.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| A 404 or an error renders the frame twice, or without it | Broken landmarks | T1 tests both depths before any styling |
| A layout route's title overrides "Page not found" | Wrong title for screen readers | Titles only on the screens themselves, never on a layout; tested at both depths |
| Glass bar and lens over a scrolling page are heavy on the phone | Dropped frames | The bar is one glass surface; traced in T9, seen on the phone at checkpoint 1 |
| Toast, icons and menu add JavaScript to every page | 160 kB limit, Lighthouse | Measured at each PR (111 kB before DN-14) |
| TalkBack doesn't run in the emulator, or its log holds no speech | The phone's own screen reader stays unproven | 15 minutes for it, then Orca. Names, roles and focus are tested in every task anyway |
| The update prompt reloads in a loop, or loses typed text | Unusable app | Reload once, only after the owner taps Update; tested with two builds |

## Decided by the owner (2026-12-22)

- **The app must work well with a screen reader, TalkBack included.** Only the owner's own
  testing is left out: the agent runs it, in one short run (T8; "don't waste much time on
  it"). An emulator is not the
  owner's phone, so gestures on the real device stay unchecked.
- **Exception W4: approved.**

## Exception W4

Three or four assertions in `not-found.test.tsx` and
`route-error.test.tsx` pin the placeholder pages' bare tags (`<main>`,
`<h1>Page not found</h1>`, `<a href="…">Reload the page</a>`). The designed screens need
classes and new words, so those lines must change. Each gets an equal check of the new
screen. Like W3: these two files only, until 2027-01-31.
