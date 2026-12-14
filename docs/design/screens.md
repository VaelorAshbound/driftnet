# Screens

Status: draft (DN-12). One section per screen group, written as each `/prototype` run
is approved. For each screen: what it shows, its states, and the contract that feeds
it. The look is `docs/design/tokens.md`; the prototypes live at `/prototypes/*` (dev
only).

## 1. The shell (run 1, `/prototypes/frame`)

The frame every screen lives in. Wide-screen navigation: **Columns** (chosen
2026-12-14 over Rail, Sidebar and Dock).

**Columns (1024px and up)**: the menu, the main column and a side column sit
together as one centred block; spare width goes to the outer edges. The main column
starts at the same x on every screen, so switching tabs never moves content
sideways.

- Menu: a solid panel at the block's left. The five tabs with names, Approve and
  Inbox counts beside them (Approve's in the urgent colour); a "More" heading, then
  Settings, Sessions and devices, Notifications, Jobs, Costs; Proof pages and Public
  audit with a "Coming" badge (not links). The current place has a brand tint and
  `aria-current="page"`. Solid, not glass: text on a fixed see-through panel over the
  moving wallpaper can't be contrast-checked, and it keeps the glass budget for
  content.
- Main column: 600px. The top row (Add, Back) sits above it, aligned to it.
- Side column: Today puts replies, the lead and money here; other screens leave it
  empty for now (later: search, once Leads exists).
- 1280px and up: menu 248px with names, side column 320px, 24px gutters (block
  1216px). 1024-1279px: menu 72px with icons only (names stay as accessible names,
  counts sit at the icon's corner, Coming rows hidden), side column 280px, 20px
  gutters.

**Everywhere**

- Below 1024px: the top row (per screen, DN-11) and the floating tab bar (Today,
  Leads, Approve, Inbox, Deals). From 1024px: the chosen wide navigation replaces the
  tab bar.
- Landmarks: one `nav` "Main", one `main` with a visually hidden `h1` naming the
  screen; a skip link first in the tab order. The chosen place has
  `aria-current="page"`.
- Switching screens is instant; content rises in only when it arrives after a
  skeleton.
- Contract: `session.current` (signed in or not; the shell never renders without
  it). Counts on the navigation (drafts waiting, new replies) come from the Approve
  and Inbox modules' list procedures when those exist; until then, none.

| Screen | States | Fed by |
|---|---|---|
| Today | loading (skeleton), live, all clear, offline, error | DN-11 content; its procedures come with the modules it summarises |
| Leads, Approve, Inbox, Deals | empty: what will appear and when, one sentence, the tab's icon, no button | nothing until their modules (DN-14 on) |
| More | hub: Account (Settings, Sessions and devices, Notifications), Engine (Jobs, Costs), Coming later (Proof pages, Public audit, not links) | static; each page has its own contract (runs 3 and 4) |
| Not found | says so, one way back to Today; no tab chosen | the router (unknown path) |

**Offline** (any screen): what was loaded stays readable. A calm solid bar,
"Offline. Showing what was loaded at 14:05.", announced politely (`role="status"`),
with Try now. Every write control stays in place, `aria-disabled`, with "Needs a
connection" beside it (`aria-describedby`). Back online: "Back online." for 3 s, then
the bar fades. Fed by: the service worker's cache (pages and the last API reads) and
the browser's `online`/`offline` events.

**Error** (a screen that failed to load): what failed in plain words, Retry, and the
request id in small type for support. Fed by: the C0 error codes in
SPEC-foundation: `INTERNAL`, `UPSTREAM_FAILED` and a network failure show this card;
`NOT_FOUND` shows Not found; `UNAUTHORIZED` goes to sign-in (run 2); `RATE_LIMITED`
and `SPEND_CAP_REACHED` get their own wording (run 4). The id is the `x-request-id`
response header.

**Loading**: Today shows DN-11's skeleton; screens with nothing to fetch render at
once.
