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
  Settings, Sign-in and devices, Notifications, Jobs, Costs; Proof pages and Public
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
| More | hub: Account (Settings, Sign-in and devices, Notifications), Engine (Jobs, Costs), Coming later (Proof pages, Public audit, not links) | static; each page has its own contract (runs 3 and 4) |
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

## 3. Settings, Sign-in and devices, Notifications (run 3, `/prototypes/account`)

Three More pages, inside the shell (Columns). Each has a visible page title.
On wide screens a side column holds what helps while you edit: the live
preview, and in One page the section index.

Settings editing model: **Drill in** (v1, chosen by the owner on a phone,
2026-12-15Z): a list of sections with a one-line summary each; a section opens
as its own page with Save, and leaving with unsaved changes asks first. The
alternatives were Cards (read-only cards, Edit opens a sheet or side panel) and
One page (every field editable in place). Sign-in and devices and
Notifications are the same in all three.

### Settings

Sections, in this order: Identity, Legal name, Company footer, Offers, Goals,
Schedule. Each saves on its own (one `version` per section), so a Save never
touches another section.

| Variant | How you edit | Wins when | Costs |
|---|---|---|---|
| 1 Drill in | A list with each section's summary; a section opens as its own page with Save | Phone-first, one thing at a time | One extra tap; you can't see two sections at once |
| 2 Cards | Every section read-only; Edit opens the sheet (phone) or a panel in the side column (wide) | Reading your setup at a glance | Edit is two layers deep on the phone |
| 3 One page | Every field editable in place; a changed section shows its own Save and Discard; jump chips (phone) or the side index (wide) | Setting everything up the first time | A long page; easy to leave a section half-changed |

| State | What it shows | Fed by |
|---|---|---|
| Loading | Skeleton cards | `settings.get` per section, `legal.get` |
| First run | "3 of 6 set" with a bar; each missing section says what waits for it ("Outreach can't send until this is set") | `settings.get` → `value: null` |
| Ready | Values (Cards), summaries (Drill in) or fields (One page) | `settings.get` |
| Editing | Save and Discard appear only on a changed section; the preview follows typing | — |
| Leave with changes | "Leave without saving?" Discard changes / Keep editing (back button, tab bar, More) | — |
| Invalid | The message under each field, focus on the first one; messages update as you type, none before the first Save | client checks, then `VALIDATION_FAILED` |
| Saving / saved | "Saving…" on the button, then a quiet "Saved" that fades | `settings.update` / `legal.update` |
| Changed elsewhere | "This section changed on another device." A table: other device vs yours, only the fields that differ; Use theirs / Keep mine | `CONFLICT` |
| Offline | Fields stay editable; Save is off with "Saving needs a connection. Your changes stay here until you're back online." | `online`/`offline` events |
| Load failed | "Settings didn't load", Retry, request id | `settings.get` error |
| Legal name | A normal field with a lock line: "Only in proposals, contracts and invoices. Never on public pages." Never in the preview | `legal.get` / `legal.update` |
| Offers | Rows of name, price range, days range; Add focuses the new name; Remove leaves "Removed · Undo" until Save; move up/down; empty: "No offers yet. Drafts can't name a price until there is one." | `settings.update({ section: "offers" })` |
| Schedule | Time zone with search; quiet hours may run overnight ("22:00 to 07:00, overnight"); a warning when the send window overlaps quiet hours | `settings.update({ section: "schedule" })` |
| Preview | The end of every email (signature, team line, postal footer) and the foot of a proof page; "Your legal name never appears in either." Side column on wide, a "Preview" fold under the section on the phone | client only |

### Sign-in and devices

Renamed from "Sessions and devices" (owner, 2026-12-15Z). One page, five cards.

| Card / state | What it shows | Fed by |
|---|---|---|
| Signed-in devices | This device first (Sign out goes to the sign-in page), then the others with when they were last active; "Sign out all other devices" when there are two or more | `session.list`, `session.revoke`, Better Auth `revokeOtherSessions` |
| Already gone | "Was already signed out" in that row, not an error | `session.revoke` → `{ revoked: false }` |
| Only this device | "Only this device is signed in." | `session.list` |
| Passkeys | Name, added, last used; Rename in place; Remove asks first (the last passkey says what you lose); Add waits for the device, then opens Rename on the new one | Better Auth `passkey.listUserPasskeys`, `passkey.update`, `passkey.delete`, `passkey.addPasskey` |
| Password | Current, new (at least 12 characters, show/hide); "Sign out my other devices" **ticked**; wrong current password says so on that field | Better Auth `changePassword({ revokeOtherSessions })` |
| Two-factor | "7 of 10 backup codes left"; under 4 left, a warning; Make new codes asks for the password, warns the old codes stop working, then shows the 10 codes once with Copy and Download | Better Auth `twoFactor.generateBackupCodes({ password })` |
| Email | Current address; Change sends a link to the new one; pending: "Check the new inbox… keeps working until you open it", Send again, Cancel change | Better Auth `changeEmail` |
| Confirm it's you | On a sign-in older than 15 minutes, a sensitive action (sign out all others, remove a passkey, new codes, change email) first asks for the passkey, then runs. Cancel changes nothing | Better Auth `freshAge` → `SESSION_NOT_FRESH` |
| Loading / offline / load failed | Skeletons; "Changes here need a connection" with every action off for that reason; "Sign-in and devices didn't load", Retry | — |

### Notifications

| Card / state | What it shows | Fed by |
|---|---|---|
| This phone: on | Send a test, Turn off here; "Sent. It should arrive in a few seconds." | `push.subscribe`, `push.unsubscribe`, `push.test` |
| Not asked | What you'd get, then Turn on notifications (the browser asks only after this tap) | `Notification.permission === "default"` |
| Blocked | Steps to allow it again in the browser | `Notification.permission === "denied"` |
| Not supported | "Install Driftnet first: open the browser menu and choose Install app." | no `PushManager` (iOS before install) |
| Stopped working | "This phone stopped getting notifications. Turn them on again." | `push.test` → subscription gone (404/410) |
| What to send | A switch per kind with an example ("Like '3 new replies'"); job failed and payment received say "Comes through quiet hours"; saves on each change | `push.preferences.get/update({ mutedKinds, expectedVersion })` |
| Changed elsewhere | "These changed on another device. You're seeing the newest." | `CONFLICT` → reload |
| Quiet hours | Now quiet: "Quiet until 07:00. Held notifications arrive as one summary."; a link to Settings, Schedule | `settings.get({ section: "schedule" })` |
| Other devices | Each device that gets notifications, Remove with Undo | (gap, below) |
| Loading / offline / load failed | As above | — |

### Contract gaps found (to settle in DN-17, before the build)

1. **C1: sign out all other devices.** No procedure. Use Better Auth's
   `revokeOtherSessions` directly, or add `session.revokeOthers`.
2. **C1: backup codes left.** The page shows "7 of 10 left"; nothing returns
   that count. Needs a small owner procedure (count only, never the codes).
3. **C2: offers.** `OfferSchema.id` is a fixed list and has no name, so "Add
   an offer" can't make a new one, and `priceUsd` is whole dollars while the
   rest of Driftnet uses cents. Either free offers (`id` UUIDv7, `name`,
   `priceCents`) or Add picks from the fixed list.
4. **C2: CONFLICT carries no current value.** "Other device vs yours" needs
   the server's `{ value, version }` in the `CONFLICT` error's data.
5. **C5: other devices.** No procedure lists subscriptions with their device
   labels; Remove needs `push.unsubscribe` by id, not only by this browser's
   endpoint.
6. **C5: `push.test` result.** Needs `{ status: "sent" | "expired" }` so the
   page can say "stopped getting notifications".
7. **Confirm it's you.** Better Auth's `freshAge` counts from the session's
   creation; the passkey check must make the session fresh again (re-sign-in
   or a fresh-session flag). Decide the mechanism and the 15 minutes.
