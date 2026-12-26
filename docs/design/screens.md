# Screens

Status: all four DN-12 runs chosen by the owner (2026-12-15); the contract gaps
below are open. One section per screen group. For each screen: what it shows, its
states, and the contract that feeds it. The look is `docs/design/tokens.md`. The
prototypes (`/prototypes/frame`, `sign-in`, `account`, `engine`; dev only) stay on
the unmerged branch `feat/dn-12-screen-prototypes`, as DN-11's did; the build
(DN-13 on) is the shipped version.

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
  audit with a "Coming" badge (not links). Refresh stands at its end, apart from the
  places. The current place has a brand tint and
  `aria-current="page"`. Solid, not glass: it keeps the glass budget for content. (It
  was also because a moving wallpaper couldn't be contrast-checked under a fixed
  panel; the wallpaper is still since DN-13 T5.)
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
- Landmarks: one `nav` "Main", one `main`, one `h1` naming the screen; a skip
  link first in the tab order. The chosen place has `aria-current="page"`. On the
  five tabs the `h1` is visually hidden.
- **Pages under More** (and More itself) have one top bar: a glass capsule with
  the back arrow and the page's name beside it, "← Jobs" (the owner, 2026-12-15).
  The name is the `h1` and takes focus when the page opens (going back, the link to
  the page you left does, if it is on the screen: DN-40); the arrow's
  accessible name says where it goes ("Back to More"). A page one level deeper (a
  run, a job, a Settings section) puts its own name there, "← Check job boards",
  and the arrow goes back one level ("Back to Jobs"). No separate back link or
  big title under the bar. A name too long for one line (large text) takes two,
  inside the same 48px; on a narrow screen with large text the bar grows. When the page before is the one the arrow names, the arrow
  goes back to it, so the phone's back button never meets the same page twice.
- **Way to More:** on a phone, a round button at the top right of Today. From
  1024px the menu lists the pages itself, and the button goes.
- A finger held on one of the app's own links opens no browser menu (the owner,
  2026-12-23). Links that leave the app, text, and the mouse's right click keep theirs.
- **Going deeper slides** (Today → More → Jobs), as in Instagram: the new screen comes
  in from the right over the old one, which moves a tenth of the way to the left and
  isn't dimmed (measured on the owner's screenshots, 2026-12-23). Going back plays it
  the other way, by the arrow or the phone's back. The wallpaper and the tab bar stay
  still. Tabs are instant, Today's from More too, there and back; so is everything from 1024px and under reduced motion.
- **Pulling down refreshes**, on every screen in the frame, by the app's own circle (the
  owner, 2026-12-23): the browser's is switched off, and an installed app has no other way
  to reload. A 48px glass circle comes with the finger and gives more the further it goes;
  its arrow turns with it. After 128px it fills with `--primary`, gets a rim in `--brand`
  and grows by a tenth: letting go is enough. It turns while it works, shows a check for
  1.5 s and leaves; under reduced motion it comes and goes without sliding, and fades
  instead of turning. It looks for a new version and runs the screen's loaders again. A new
  version is a toast from the start: "Getting a new version…", then "A new version is
  ready". Without a connection, or an answer within ten seconds, what was loaded stays, and
  a toast says "Couldn't refresh. Are you online?". Only from the very top, with one finger, mostly
  downwards; never from a sheet, a dialog or a toast. It is a real button, "Refresh", right
  after the skip link: out of sight until it has the keyboard's focus, and always there for
  a screen reader, which hears "Refreshing…" and "Up to date".
- **Refresh by a tap or a click** (the owner, 2026-12-23; WCAG 2.5.7, pulling needs a finger
  that can drag): a 48px round glass button at the right end of More's bar, and the last row
  of the wide menu. Both press the circle, which comes and shows the rest.
- **Swiping sideways changes the tab**, as in Instagram (the owner, 2026-12-23), in the order of
  the tab bar. The page follows the finger with the next one beside it, and the lens goes along.
  Past half way, or with a quick flick, the next one lands, as fast as the finger was going
  (0.15 to 0.3 s); otherwise the page comes back. Before Today and after Deals it gives a little.
  Not on More and the pages under it, from 1024px, or over a sheet; the screen's edges are the
  phone's (back). Under reduced motion it follows the finger, then is there at once. The tab
  bar does the same without a gesture.
- Tapping a tab is instant; content rises in only when it arrives after a
  skeleton.
- Contract: `session.current` (signed in or not). The shell never renders for a browser
  that didn't sign in, and leaves for the sign-in page when that sign-in no longer
  counts (ADR 0008). Counts on the navigation (drafts waiting, new replies) come from the Approve
  and Inbox modules' list procedures when those exist; until then, none.

| Screen | States | Fed by |
|---|---|---|
| Today | loading (skeleton), live, all clear, offline, error | DN-11 content; its procedures come with the modules it summarises |
| Leads, Approve, Inbox, Deals | empty: what will appear and when, one sentence, the tab's icon, no button | nothing until their modules (DN-14 on) |
| More | hub: Account (Settings, Sign-in and devices, Notifications), Engine (Jobs, Costs), Coming later (Proof pages, Public audit, not links). One glass panel per group; each row is icon, name, a short value on the right, chevron (the owner, 2026-12-15): Sign-in and devices "2 devices", Notifications "On", Jobs "2 failed" (destructive colour when something needs you), Costs "$23.40 of $60"; Settings none | the values need a summary procedure (gap S1 below); each page has its own contract (runs 3 and 4) |
| Not found | says so, one way back to Today; no tab chosen | the router (unknown path) |

**Offline** (any screen): what was loaded stays readable. A calm solid bar,
"Offline. Showing what was loaded at 14:05.", at the top of the screen's column, with Try
now. A live region in the frame announces it, once. "Driftnet doesn't answer." when the
device has a network and our server is silent. Every write control stays in place, `aria-disabled`, with "Needs a
connection" beside it (`aria-describedby`). Back online: "Back online." for 3 s, then
the bar goes. Fed by: the service worker's cache (pages and the last API reads, ADR 0013)
and the browser's `online`/`offline` events.

**Error** (a screen that failed to load): what failed in plain words ("Jobs didn't
load"), Retry, and the request id in small type for support. The card takes the
screen's place, so the navigation and the way back stay. The id finds the reason in
the log: a failure on the server has its own, any other the one of its error report. It
comes a moment later, in room kept for it, so Retry doesn't move; without a connection
there is none. Retry
runs the screen's loader again in place, with a spinner; when the screen's own code
failed, it reloads the page, as it does before the page is alive. The error's text is
never shown, nor in the page's HTML. Fed by: the C0 error codes in SPEC-foundation:
`INTERNAL`, `UPSTREAM_FAILED` and a network failure show this card; `NOT_FOUND` shows
Not found; `UNAUTHORIZED` goes to sign-in (run 2); `RATE_LIMITED` and
`SPEND_CAP_REACHED` get their own wording (run 4).

**Loading**: Today shows DN-11's skeleton; screens with nothing to fetch render at
once.

**Contract gap S1** (found 2026-12-15): the More rows' values come from four
modules. One `shell.moreSummary` read (devices signed in, push on or off, failed
runs needing you, spend and cap this month) keeps More to one request; until it
loads, rows show no value, and a failed load leaves them blank rather than
showing an error.

## 2. Sign-in (run 2, `/prototypes/sign-in`)

Outside the shell: the wallpaper and one glass card, 400px wide, in the middle
of every width, with the Driftnet wordmark as its first row (Back takes its
place on the later steps). The card hangs from 16% of the window's height, not
from its centre: it grows downwards, so nothing above an error moves. In a
short window it starts at the top, so the field you type in stays visible above
the keyboard.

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
| Ready | The variant's first screen, "Last signed in with your passkey" | what this browser remembers (`device-memory.ts`) |
| Waiting | "Check your device", Cancel (Escape cancels); on an upright phone the fingerprint waits in a ring low on the screen, over the phone's own reader | `/passkey/*-authenticate*` (browser prompt open) |
| From the email field | The browser's own list has the passkey; choosing it signs in. Only where somebody signed in before | the same, `mediation: "conditional"` |
| Cancelled | "Nothing changed. Try again, or use your password." under the passkey's button. Not an error, and also what a device without the passkey ends in: browsers don't say which | `NotAllowedError` |
| No passkeys here | "This browser can't use passkeys. Use your password." on the email field | no WebAuthn in the browser |
| Not this passkey | "Driftnet doesn't have this passkey any more. Use your password, then add a new one."; the device is told to stop offering it | 401 `PASSKEY_NOT_FOUND` |
| Password | Email (`username`), password (`current-password`, show/hide), Forgot | `signIn.email` |
| Wrong details | "Email or password is wrong." on both fields, never says which | `signIn.email` 401 |
| Code | 6 digits (`one-time-code`, numeric), "Trust this device for 30 days" **unticked** (each sign-in starts them again), backup-code link | `twoFactor.verifyTotp` (`trustDevice`) |
| Wrong code | "That code didn't work. Codes change every 30 seconds." | `twoFactor.verifyTotp` error |
| Backup code | One field; each code works once; its dash is ours to add | `twoFactor.verifyBackupCode` |
| Too many tries | "Too many tries. Try again in N minutes.", submit off with that reason; then "You can try again now." | Better Auth's 429 and its retry time (C0 `RATE_LIMITED`) |
| Human check | Turnstile's box in the card when it asks; buttons off until it passes | the captcha plugin (Turnstile) |
| Offline | "Signing in needs a connection.", buttons off with that reason | `online`/`offline` events |
| Check failed | "The check that you're a person didn't work. Try again, or reload the page." | Turnstile's script blocked, its own error, no token within 15 seconds of a try (not counted while it asks), or a refused one |
| Took too long | "That took too long. Sign in again." above the button, and as part of the password field, which gets the focus; the email still there | `twoFactor.*` 401 `INVALID_TWO_FACTOR_COOKIE` (10 minutes after the password) |
| Too many wrong codes | "Too many wrong codes. Sign in again.", in the same two places; the email still there | `twoFactor.*` 400 `TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE` (five after one password) |
| Something else | "That didn't go through. Try again." | any other answer, or none within 20 seconds |
| Forgot password | Email (what you typed comes along), then always "Check your inbox": "If that's your email, a reset link is on its way. It works once, for 1 hour.", and Send another link | `/request-password-reset` (Resend), with Turnstile |
| Set a new password (`/reset-password#<token>`) | New password (`new-password`, at least 12 characters, "You'll be signed out everywhere"), then Sign in with "Password saved. Sign in with it." | `/reset-password` |
| Link expired or used | "This link doesn't work any more"; "Send a new link" opens the forgotten password | 400 `INVALID_TOKEN`, or no token behind the `#` |
| Change your email? (`/confirm-email#<token>`) | Both links lead here. Nothing happens until "Yes, change it": mail programs open links by themselves. Then "One more step" (after the old address's yes), "Email changed", or that the link doesn't work any more | `account.followEmailLink` |
| Next step didn't load | "The next step didn't load. Reload the page, then try again." | the later steps' code, which comes when the form is sent |
| Signed out | "You were signed out on this device." until the first try, also as part of the email field | `session.current` → `UNAUTHORIZED` after `session.revoke` elsewhere, or expiry |
| Add a passkey (after a password sign-in) | "Use your fingerprint next time?" Add a passkey / Not now, once per device, and only where the device checks fingers, faces or a screen lock itself | `/passkey/*-registration*` |
| Success | Straight to Today, no splash | `session.current` |

Said to a screen reader once, wherever the focus is (DN-17): what is wrong with a
field is its description when the focus moves there, and an alert when it was there
already (Enter in the field); "Signing in…" while a try is on its way. A note stays
above the button, not above the fields: they would jump when it goes. Without
JavaScript the page says that signing in needs it.

Built in DN-17: the email and password form, the code, the backup code, and
every state of theirs above. Built in DN-18: all of the passkey's. Built in DN-19:
the forgotten password, and the pages that links in our mails lead to. A password
has at least 12 characters (`pnpm owner:create` asks for that).

## 3. Settings, Sign-in and devices, Notifications (run 3, `/prototypes/account`)

Three More pages, inside the shell (Columns). Each has a visible page title.
On wide screens a side column holds what helps while you edit: the live
preview, and in One page the section index.

Settings editing model: **Drill in** (v1, chosen by the owner on a phone,
2026-12-15Z): a list of sections with a one-line summary each; a section opens
as its own page with Save, and leaving with unsaved changes asks first. The
list uses the More rows (one glass panel, name with its summary below,
chevron); an open section names itself in the top bar, "← Identity", whose
arrow asks first too. The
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
| Saving / saved | "Saving…" on the button, then a quiet "Saved" where the button was, with the focus on it (DN-22: it stays until you type again; a line that fades is missed by a slow reader) | `settings.update` / `legal.update` |
| Changed elsewhere | "This section changed on another device." Only the fields that differ, other device beside yours under each name (DN-22: not a table, which is too narrow on a phone); Use theirs / Keep mine | `CONFLICT` |
| Offline | Fields stay editable; Save is off with "Saving needs a connection. Your changes stay here until you're back online." | `online`/`offline` events |
| Load failed | "Settings didn't load", Try again | `settings.get` error |
| Signed out meanwhile | "You’re signed out. Sign in in another tab, then save again.", with a link that opens one. What you typed stays | a save → `UNAUTHORIZED` |
| Legal name | A normal field with a lock line: "Only in proposals, contracts and invoices. Never on public pages." Never in the preview | `legal.get` / `legal.update` |
| Offers | They start empty: the owner types them, and no price stands in this public repository. Rows of name, price range, days range; Add focuses the new name; Remove leaves "Removed · Undo" until Save; move up/down; empty: "No offers yet. Drafts can't name a price until there is one." | `settings.update({ section: "offers" })` |
| Schedule | Time zone with search; quiet hours may run overnight ("22:00 to 07:00, overnight"); a warning when the send window overlaps quiet hours | `settings.update({ section: "schedule" })` |
| Preview | The end of every email (signature, team line, postal footer) and the foot of a proof page; "Your legal name never appears in either." Side column on wide, a "Preview" fold under the section on the phone | client only |

### Sign-in and devices

Renamed from "Sessions and devices" (owner, 2026-12-15Z). One page, five cards.

| Card / state | What it shows | Fed by |
|---|---|---|
| Signed-in devices (built, DN-19) | This device first (Sign out goes to the sign-in page), then the others with the day they were last active; "Sign out all other devices" when there are two or more | `session.list`, `session.revoke`, `session.revokeOthers`, Better Auth `/sign-out` |
| Already gone | "Was already signed out" in that row, not an error | `session.revoke` → `{ revoked: false }` |
| Only this device | "Only this device is signed in." | `session.list` |
| Passkeys (built, DN-18) | Name, added; Rename in place; Remove asks first (the last passkey says what you lose); Add waits for the device, then opens Rename on the new one. No "last used": nothing keeps it | Better Auth `/passkey/list-user-passkeys` (trimmed to id, name, date and credential id), `update-passkey`, `delete-passkey`, `*-registration*` |
| Password (built, DN-19) | A button opens the form in the card. Current, new (at least 12 characters, show/hide); "Sign out my other devices" **ticked**; wrong current password says so on that field | Better Auth `changePassword`, with our own `signOutOthers` (never its `revokeOtherSessions`: that would sign this device out too) |
| Two-factor (built, DN-19) | "7 of 10 backup codes left"; under 4 left, a warning; Make new codes asks for the password, warns the old codes stop working, then shows the 10 codes once with Copy and Download | `account.get` (the count), Better Auth `twoFactor.generateBackupCodes({ password })` |
| Email (built, DN-19) | Current address; Change sends a link there first, then one to the new address (ADR 0010), and the card says which inbox it waits for; Send again (once the first link was opened: Start again), Cancel change | `account.get`, `account.changeEmail`, `account.cancelEmailChange` |
| Confirm it's you | On a sign-in older than 15 minutes, a sensitive action (sign out all others, remove a passkey, new codes, change email) first asks for the passkey, then runs. Cancel changes nothing. Without a passkey here: "You signed in a while ago, so this needs a new sign-in first.", with a link | Better Auth `freshAge` → `SESSION_NOT_FRESH` |
| Loading / offline / load failed | Skeletons; "Changes here need a connection" with every action off for that reason; "Sign-in and devices didn't load", Retry | — |

### Notifications (built, DN-23)

| Card / state | What it shows | Fed by |
|---|---|---|
| This device: on | Send a test, Turn off here; "Sent. It should arrive in a few seconds." | `push.get({ endpoint })` → `isThis`, `push.test`, `push.remove` |
| Not asked | What you'd get, then Turn on notifications (the browser asks only after this tap) | `Notification.permission === "default"`, `push.subscribe` |
| Blocked | How to allow it again: in the installed app, and in a browser tab | `Notification.permission === "denied"` |
| Not supported | "Install Driftnet first: open the browser menu and choose Install app." | no `PushManager` (iOS before install) |
| Stopped working | "This device stopped getting notifications. Turn them on again." | the browser has a subscription our server hasn't: `push.test` → `expired`, or removed on another device |
| What to send | A switch per kind with an example ("Like '2 new replies'"); failed jobs and payments say "Comes through quiet hours"; saves on each change | `push.setMuted({ mutedKinds, expectedVersion })` |
| Changed elsewhere | "These changed on another device. You're seeing the newest." | `CONFLICT` → `push.get` |
| Quiet hours | When they are; now quiet: "Quiet until 07:00. What can wait arrives then, as one summary."; a link to Settings, Schedule | `push.get` → `quietHours`, `quietUntil` |
| Other devices | Each device that gets notifications; Remove, with Undo in its place | `push.remove({ id, isRemoved })` |
| Loading / offline / load failed | As above | — |

### Contract gaps found (to settle in DN-17, before the build)

1. **C1: sign out all other devices.** Settled in DN-19: `session.revokeOthers`.
2. **C1: backup codes left.** Settled in DN-19: `account.get` has the count, never the
   codes.
3. **C2: offers.** Settled in DN-22: free offers (`offerId` UUIDv7, `name`,
   `priceCents`, `days`).
4. **C2: CONFLICT carries no current value.** Settled in DN-22: the page asks
   `settings.get` again. An error stays free of what the owner typed.
5. **C5: other devices.** Settled in DN-23: `push.get` lists them by id and
   label, never by address; `push.remove` goes by id.
6. **C5: `push.test` result.** Settled in DN-23: `{ status: "sent" | "expired" }`.
7. **Confirm it's you.** Settled in DN-18: the check is a sign-in with the
   passkey. It makes a new session, which is fresh for 15 minutes, and ends
   this browser's old one.

## 4. Jobs and Costs (run 4, `/prototypes/engine`)

Two More pages, inside the shell (Columns): what runs in the background and
what it costs. Owner answers (2026-12-15Z): a push at 80% of the cap, once a
month ("system" kind); the cap stops AI only; runs are shown for 14 days, plus each
job's latest run and failed runs until retried or dismissed; failed runs can be
dismissed.

Chosen: **Feed** (v1, the owner on a phone, 2026-12-15Z). The owner's note
on the first filter area (a "2 failed runs need you" note, chips, then a wide
job menu): too many layers saying the same thing. Now one row of chips, where
Failed and Running carry their count (failed in red), and the job menu sits
quietly in the Runs card's header. No separate note.

| Variant | Answer to "is the engine OK?" | Wins when | Costs |
|---|---|---|---|
| 1 Feed | Every run, newest first, grouped by day; chips All, Failed (count, red), Running (count); the job menu in the list's header. Costs: cap meter, then by service, by task, what it bought | You want to see what happened, in order | The answer is a list to read, not a sentence |
| 2 Per job | One row per job (failing first) with its last run and next run; a job opens its own runs. Costs adds the month-so-far chart with the forecast and the cap line | Six jobs, each with its own rhythm | One tap more to see a run; needs per-job data the contract lacks |
| 3 Engine | One page: a status line ("2 jobs need you · $23.40 of $60"), Needs you, Running now, Money this month, Next up. All runs and Costs one tap deeper; More shows a single Engine item | A daily glance from the phone | Two pages become three; the full lists sit one level down |

### Jobs

| State | What it shows | Fed by |
|---|---|---|
| Loading | Skeleton cards | `jobs.list` |
| Ready | Runs with icon and word per status: done (its summary), running ("attempt 2 of 5 · started 42 s ago", ticking), waiting ("Tries again in 5 min: …"), queued, skipped (why), failed ("Failed after 5 of 5 attempts: …") | `jobs.list` |
| Needs you | Each failed run with Retry and Dismiss; Dismiss leaves "… dismissed. Undo" | `jobs.retry`, `jobs.dismiss` |
| Filtered, nothing | "No failed runs of Find new places need you." Clear filter | `jobs.list({ only, jobId })` |
| Nothing ran yet | "No jobs yet", which job comes first and when; no filters | `jobs.list` → empty, `jobs.overview` |
| Live | A running run finishes in place; a new run joins the top, or "1 new run · Show" when you've scrolled down | refetch on focus / interval |
| Run details | Job name, status line, Retry and Dismiss (failed only), started, ended, took, attempts, error code and text, job id and schedule, run id with Copy | `jobs.get` |
| From the push | Run details with "Opened from the 'job failed' notification." | C5 `job-failed` push → `/more/jobs/<runId>` |
| Retried elsewhere | "This run already started again, from another device." | `jobs.retry` → `CONFLICT` |
| Offline | "Offline. Showing runs as of 14:02. Changes need a connection."; Retry and Dismiss off for that reason | `online`/`offline` events |
| Load failed | "Jobs didn't load", Retry | `jobs.list` error |

### Costs

| State | What it shows | Fed by |
|---|---|---|
| Ready | "$23.40 of $60" with a meter (spent, held, left); "Held while 2 AI calls finish. Unused money comes back."; the amount waiting for OpenRouter's numbers; a forecast line | `spend.summary` |
| By service | Bars for AI, browser runs, email, database; "The cap stops AI only. The others are counted here and never stopped." | `spend.summary.byService` |
| By AI task | Table: task, calls, total, each | `spend.summary.byTask` (gap: calls) |
| What it bought | Sites audited and first emails drafted this month, with the price of each. Not built: it comes with those modules | (gap) |
| Chart (Per job) | Spend by day so far, the forecast dashed, the cap dashed and named; a "Move through the month" slider moves the crosshair; Show as a table | (gap: per-day series) |
| No cap | "AI drafts and audits are off until you set one. Without a cap the limit is $0." Set a cap | `capCents: 0` |
| Near (80%) | "82% of the cap is used. AI pauses when the next call might not fit under $60, until 1 January." | `spentCents ≥ 0.8 × capCents` |
| Reached | Meter in red; "AI is paused until 1 January. Or until you raise the cap. Everything that isn't AI goes on."; Raise the cap | `spentCents ≥ capCents` |
| Set the cap | Field in dollars; over $1,000 refused; a cap below the spent amount warns that AI pauses on save; "Saving…", then "Cap saved: $75 a month." | `spend.setCap({ capCents, expectedVersion })`, `VALIDATION_FAILED` |
| Changed elsewhere | "The cap changed on another device: $80." Use theirs / Keep mine | `spend.setCap` → `CONFLICT` |
| Last month | Month menu; what it cost in all, without a cap: the one of then isn't kept | `spend.summary({ month })` |
| Offline / load failed | As Jobs | — |

### Contract gaps found (to settle before the build)

1. **C3: next run.** Settled (DN-21): `jobs.overview` has each job's
   `{ every, nextAt }`, and how many runs failed or aren't finished.
2. **C3: per-job summary.** Not needed: only the Per job variant asked for it.
3. **C3: dismiss.** Settled (DN-21): `jobs.dismiss({ runId, isDismissed })`.
4. **C3: retention.** Settled (DN-21): the page shows 14 days, plus
   each job's latest run and undismissed failures (owner answer 3).
5. **C4: per-day series.** Not needed: only the Per job variant's chart asked
   for it. The forecast line reckons with the month so far.
6. **C4: call counts and unknown amount.** Settled (DN-25): `byTask` has
   `calls`, and there is `unknownCents`.
7. **C4: what it bought.** Sites audited and first emails drafted per month
   come from other modules (audit, outreach); a read model or a count per
   task is needed.
8. **C5: cap warning push.** A "system" push at 80% of the cap, once a month
   (owner answer 1). Settled (DN-25): `foundation.tell-cap-near`.

## 5. Leads and Add a lead (run 5, `/prototypes/leads`)

Chosen: **List** (v1, the owner, 2026-12-26Z; it was open to them on the laptop and,
through a tunnel, on the phone).
The owner's answers: after Save you stay in the list; the tab always opens on New; the keys
(J, K, S, D, Z, /) stay, with "Turn keys off".

The prototype is on the branch `feat/dn-65-leads-prototype`, which is never merged. The
states below hold for all three variants; they differ in how you get through a pile of
new ones.

| Variant | How you decide | Wins when | Costs |
|---|---|---|---|
| 1 List | Scan: about five rows on a phone, one line of the post, Save and Dismiss as icons at the row's end. Wide: the whole lead beside the list | Most can be judged by name and site | One line says little; the icons are the smallest targets of the three |
| 2 Cards | Read, then decide: two on a screen, four lines of the post, two wide buttons | The post decides | Most scrolling; solid cards, not glass (too many for the glass budget) |
| 3 Days | One is open, the rest of its day are single lines. A decision opens the next in the same place, so the buttons stay under the thumb. Each day counts down to "All decided"; Undo has its own line | You work through the pile from the top | One in full at a time; comparing takes taps; needs counts per day |

| State | What it shows | Fed by |
|---|---|---|
| Loading | Skeleton in the shape of the rows | `lead.list` |
| No leads yet | One centred card with "Add a lead"; no search, no views | `lead.overview` → all counts 0 |
| Ready | Five views with counts; name, where and when it was seen, the post, the site | `lead.list({ view })`, `lead.overview` |
| Open one | What a row says is one link to the lead's page (DN-73); Enter opens the one with the focus. Back is on that lead, in the same place | `/leads/$leadId` |
| Other views | Status with icon and word; Dismissed has "Bring back" | `lead.list`, `lead.setStatus` |
| Empty view | Words of its own for each | `lead.list` → empty |
| Same as another?, Leaves in 5 days | A mark on the row | `hasQuestion`, `leavesAt` |
| Decided | The row folds away in 200 ms, the focus goes to the next; Undo for the last one until the next | `lead.setStatus({ expectedVersion })` |
| Failed | The row is back: "That didn't reach Driftnet. Nothing changed." Try again | `lead.setStatus` error |
| Changed elsewhere | The lead is read again. It has what you wanted: "Already saved on another device." Anything else: the row shows how it is now, and you decide again | `CONFLICT`, then `lead.get` |
| Gone | The row goes, one message says so | `NOT_FOUND` |
| Search | While typing, found letters marked; nothing found: Search everywhere (only when tapped), Clear | `lead.list({ search })` in this view; Search everywhere: once for each view |
| Filter | One source or all; nothing: Clear filter | `lead.list({ sourceId })`, sources from `lead.overview` |
| More | The next page near the end, then "That's all 16" | cursor |
| New ones came | "3 new · Show", over the list | `lead.overview` read again |
| Offline | The list with its age; Save, Dismiss and Add off, with why | `online`/`offline` |
| Load failed | Error card with the request id | `lead.list` error |
| Add: open | One field for a website or a name that says back what it understood; a note | none |
| Added, known, dismissed once | The sheet closes, a message with Open | `lead.add` → `added`, `known`, `was-dismissed` |
| Known, with 100 notes | Stays open, nothing saved; the words are kept, without a link to the lead (gap 3) | `lead.add` → `VALIDATION_FAILED` on `note` |
| Asked to be deleted | Stays open: "So they can't be added again." | `deleted-on-request` |
| Not valid, sending, offline | What was typed stays | `VALIDATION_FAILED`, errors |
| No answer | "No answer from Driftnet. It may have been added. Trying again won't add it twice." | errors |
| Sent, no answer, then changed | The first one came through: "This may be in your leads already." Look finds that one, or add this as a new one | `IDEMPOTENCY_KEY_REUSED`, then the earlier tries sent again: the one that came through gets its answer |
| Closed with words in it | "Discard this lead?" Keep writing has the focus. After a try without an answer it says that it may be in your leads already, and if you changed something since, that this isn’t saved | none |
| Left for another tab on the way | It comes as a message: added, "Not added yet", or that it may have been added; and that it is still in the sheet | the answer |

### Contract gaps found

None needs a change to the contract. Settled with the owner (2026-12-26):

1. **When the next search is** has no source until the first source module: "All caught up"
   leaves it out until then.
2. **How many a search or a filter found** isn't said by anything: the end of the list says
   "That's all", with a number only for a whole view.
3. **A known lead with 100 notes** is refused without its `leadId`: the form says so and
   keeps the words, without a link.
4. **"Search everywhere"** is five calls, one for each view, and only when tapped.
5. **The preview beside the list** (wide screens) shows the row at once, 200 characters of
   the post; the rest comes with `lead.get`, which is there.

Only Days needed counts per day: not needed now.

### Findings for the kit

- By day, red words (field errors) on the see-through sheet measure 3.6:1, and so does a
  question's text over an open sheet. Both are solid in the prototype.
- A message with an action has the role `dialog`: page keys must not ask for that role to
  find out whether a sheet is open.
- The app's messages load after the page: on a slow connection a decision can come first,
  and its Undo was lost. The prototype waits for them; the real screen has to as well (DN-69).

## 6. A lead's page, and "Is this the same?" (run 6, `/prototypes/lead`)

Chosen: **Profile** (v1, the owner, 2026-12-26; it was open to them on the phone and the laptop).
The owner's answers: when both have a website the older one's shows, and Edit changes it; "Not the
same" counts for both, also after they are taken apart; the sentence "What we know" stays.

The prototype is on the branch `feat/dn-72-lead-prototype`, which is never merged. The states below
hold for all three variants; they differ in what the page is built around.

| Variant | Built around | Wins when | Costs |
|---|---|---|---|
| 1 Profile | Who: initials, the sentence, site, address, phone; then What they wrote, Notes, History, each with its newest item, opening in place | You want to know at a glance who it is | Older posts and notes are one tap away |
| 2 Story | What happened: one conversation by date, theirs on the left, your notes on the right, events between; the note field on top | You come back to a lead later | Gets long; address and phone are further down; needs one mixed list |
| 3 Post | What they need: the newest post in large type; Notes, Earlier and History behind a switch | The post decides | Weak for one from the map, which wrote nothing; one part at a time |

**In all of them.** On a phone the status and its next step stand on the tab bar, under the thumb
("Save" and Dismiss, "I wrote to them", "They answered", Won and Lost). The status itself opens a
sheet with all seven and what each means. From 1024px they are a card in the side column, with who
they are below it. In Profile the notes come below that, and what they wrote and the history start
open.

| State | What it shows | Fed by |
|---|---|---|
| Loading | The name from the list at once, a skeleton for the rest | `lead.list`'s row, then `lead.get` |
| Ready | The sentence, site, where they are, posts, notes, history | `lead.get` and `lead.timeline`, together; older ones: `lead.sightings`, `lead.timeline` |
| History didn't come | The rest is there; "That didn't load", Try again in its place | `lead.timeline` error |
| Same as another? | How many may be the same one, Compare opens the second screen | `questions` |
| A post | What they wrote, as text with its line breaks and never as HTML; the source, the day, a link to the original | `ShownSighting` |
| A line of history | A title, a detail, the day; Open, when it leads to a page of the app; any type, also one this version doesn't know | `LeadEvent` |
| Almost nothing | "You added this one by hand. Nothing else is known yet." Each empty part says what fills it | `lead.get` |
| A person without a site | "No website yet, add one" opens Edit | `lead.get` |
| Long | A name over two lines is whole in the page; a post is cut, "Show all 7,320 characters"; "Show older" | `lead.sightings`, `lead.timeline` |
| Status | Changes at once, with Undo; a second tap right after is ignored, since another step stands there now | `lead.setStatus({ expectedVersion })` |
| Status failed | Back as it was, Try again | errors |
| Changed elsewhere | "It's Contacted now"; when that is what you wanted, it is simply done | `CONFLICT`, then `lead.get` |
| In contact before | "In contact since 3 December", whatever the status | `contactedAt` (gap 3) |
| Leaves in 5 days | On top, with Save | `leavesAt` |
| From the map, no words | "Where they were seen", not "What they wrote" | no `title` and no `text` in any |
| Note: write, edit | The field grows; saved; the focus goes back to Edit | `note.save` |
| Note changed elsewhere | Theirs and yours, "Use theirs" or "Keep mine" | `CONFLICT`, then `lead.get` |
| Note removed elsewhere, while you edit | Says so; what you typed can be saved as a new note | `CONFLICT` or `NOT_FOUND`, then a `lead.get` without it |
| Note failed | What was typed stays, Try again | errors |
| Note removed | Undo in its place, which has the focus; for a day, and not over 100 notes | `note.remove({ isRemoved })` |
| 100 notes, too long, unsaved | Says so before sending; "Discard this note?" on the way out | `VALIDATION_FAILED` |
| Edit | Name, website, business or person; what was typed stays | `lead.update` → `saved`, `CONFLICT` |
| Website is another's | "Larkhaven Bakery has this website. Are they the same?" Compare the two | `website-taken`, then `lead.get` of that one |
| Website of one who asked to be deleted | Says it can't be used | `deleted-on-request` |
| Joined | "Also: Larkhaven Cafe", Take apart; then what stays here, and Undo in its place | `joined`, `same.takeApart`, `same.join` |
| An old address | Opens the one that stayed, says so once | another `leadId` in the answer (gap 1) |
| Gone | "This lead is gone": Back to the leads, Add a lead. Also when it goes while you look | `NOT_FOUND` of `lead.get`. After that of any other procedure the page asks `lead.get` first: it can be the note or the other lead that is gone |
| Delete for good | Asks once and says what goes. No search brings them back, but you can add them again. "They asked for it": nobody can; known only by a name, it says that this can't be promised | `lead.erase({ isByRequest })` |
| Delete failed | Try again; without an answer the page asks `lead.get` first, and one that is gone already counts as done. Halfway through their other leads: the list stays, with what is done and what isn't, as our server can't find it again | `lead.erase` errors |
| Their other leads | Only with "They asked for it": each with why and its own switch, none on; many, none found, looking, couldn't look | `lead.alsoTheirs`, then `lead.erase` for each |
| Offline | All that is loaded, with its age; changes are off, with why | `online`/`offline` |
| Load failed | Run 1's error card with the request id | `lead.get` error |

**Is this the same?** Two columns, also on a phone: older on the left, newer on the right, what they
share as a band across both, with an icon and a word.

| State | What it shows | Fed by |
|---|---|---|
| A question | Names, the match, website, where they were found, what they wrote last; "1 of 3"; what happens if they're the same | `questions`, then `lead.get` of the other; until that is here, or without it, what `questions` says |
| Only the name | "Only the name matches, and two can share a name" | `because` = `["name"]` |
| Same | "Now they're one", with Take apart; then the next question. The page goes on with the lead that stayed | `same.join`'s `leadId`, then `lead.get`; `same.takeApart` |
| Taken apart again | "Two again. Driftnet won't ask about these two again", with Join again | `same.takeApart`, `same.join` |
| Not the same | The next question, or back to the lead | `same.refuse` |
| One of the two is gone, or already joined | Says so, and goes on; when it is this lead: Gone | `NOT_FOUND`, then `lead.get`; or the same answer |
| Failed, offline | Nothing changed, Try again; off, with why | errors |

### Contract gaps found, and settled

None needs a change of the contract.

1. **An old id** is answered with the lead that stayed. The page looks for it among `joined` and says
   once which one it was (DN-73).
2. **One mixed list** was for Story only: not needed.
3. **Who wrote to them** isn't in `contactedAt`: the page says since when, not who. The outreach module
   writes its own line in the history. A day that the owner set goes when they move the lead back to
   New or Saved, and Undo sets today. Accepted: it is rare, and the history keeps the first day.
4. **The other lead of a question** is a `LeadRow`: no category, no place, no number of notes, and
   `because` says only which kind of thing they share. The screen reads both with `lead.get`, as it
   does for a website that is taken (DN-76).
5. **Address and phone** are only in the sightings. The page takes both from the newest place among the
   25 that come with it, never from two, and says "and 2 more places" when others have another
   address. None among them: none on top, and it is in the older ones below (DN-73).

### Findings for the kit

- **A type size is missing** for a post in large type (Post: 20px on 28px). Not needed now.
- **The dock moves messages up**: with it on the page, a message rests above it.
- **A name over 45 characters** fills three lines of the top bar: it is cut after two there, and
  whole in the page.
