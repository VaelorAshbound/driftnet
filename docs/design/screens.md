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

## 2. Sign-in (run 2, `/prototypes/sign-in`)

Outside the shell: the wallpaper, the Driftnet wordmark and one glass card,
400px wide and centred at every width (top-aligned when the window is short,
so the field you type in stays visible above the keyboard).

Flow: **Both** (v3, chosen by the owner on a phone, 2026-12-15Z): the passkey
button, "or", then the email and password form, all on the first screen.
Nothing hides behind a link; the passkey stays the first and biggest action.
The alternatives were Touch (passkey only) and One field (email first, passkey
offered in autofill).

Fed by Better Auth's own endpoints under `/api/auth/*` (SPEC-foundation C1:
Driftnet does not wrap them). Every form is a real `<form method="post">` with
`autocomplete` on each field; a button that can't be used says why beside it.

| State | What it shows | Fed by |
|---|---|---|
| Ready | The variant's first screen, "Last signed in with your passkey" | the last-login-method plugin |
| Waiting | "Check your device", Cancel (Escape cancels) | `signIn.passkey` (browser prompt open) |
| Cancelled | "Nothing changed. Try again, or use your password." Not an error | `signIn.passkey` rejected by the user |
| No passkey here | One line, then the password path | `signIn.passkey` finds no credential |
| Password | Email (`username`), password (`current-password`, show/hide), Forgot | `signIn.email` |
| Wrong details | "Email or password is wrong." on both fields, never says which | `signIn.email` 401 |
| Code | 6 digits (`one-time-code`, numeric), "Trust this device for 30 days" **unticked**, backup-code link | `twoFactor.verifyTotp` (`trustDevice`) |
| Wrong code | "That code didn't work. Codes change every 30 seconds." | `twoFactor.verifyTotp` error |
| Backup code | One field; each code works once | `twoFactor.verifyBackupCode` |
| Too many tries | "Too many tries. Try again in N minutes.", submit off with that reason | Better Auth's 429 and its retry time (C0 `RATE_LIMITED`) |
| Human check | Turnstile's box in the card when it asks; buttons off until it passes | the captcha plugin (Turnstile) |
| Offline | "Signing in needs a connection.", buttons off with that reason | `online`/`offline` events |
| Forgot password | Email, then always "If that's your email, a reset link is on its way. It works once, for 1 hour." | `requestPasswordReset` (Resend) |
| Set a new password | New password (`new-password`, at least 12 characters), then Ready with "Password saved. Sign in with it." | `resetPassword` |
| Link expired or used | Says so; "Send a new link" | `resetPassword` invalid-token error |
| Signed out | "You were signed out on this device." once, above Ready | `session.current` → `UNAUTHORIZED` after `session.revoke` elsewhere, or expiry |
| Add a passkey (after a password sign-in) | "Use your fingerprint next time?" Add a passkey / Not now | `passkey.addPasskey` |
| Success | Straight to Today, no splash | `session.current` |

To settle in DN-17: the minimum password length (the prototype says 12;
Better Auth's default is 8) and the reset link's lifetime (1 hour in the copy).
