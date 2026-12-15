# DN-12 run 3 of 4: settings, sign-in and devices, notifications

Brief for `/prototype`. Read with: `AGENTS.md`, `CONSTRAINTS.md`,
`docs/design/tokens.md` (version 1.1), `SPEC-foundation.md` sections 1, 2 and 4
and contracts C0, C1, C2 and C5, `wi show DN-17`, the run 1 and run 2 briefs
and `docs/design/screens.md` sections 1 and 2.

## The one thing

The three Account pages behind More: **Settings** (what every module reads),
**Sign-in and devices** (passkeys, password, codes, email, signed-in devices)
and **Notifications** (push on this phone, per kind). The owner fills Settings
in once, then comes back rarely; the other two are checked when something
feels wrong ("is someone else signed in?", "why didn't I get a push?").

The look is decided (tokens 1.1, runs 1 and 2). The pages render inside the
run 1 frame: tab bar on the phone with More as the way in, Columns from
1024px (main column 600, side column 320). Variants differ in **how Settings
is edited**. Sign-in and devices and Notifications are lists of rows with
actions, not forms, so they are built once and shared by every variant.

## Variants: 3, each a different answer to "how do I change a setting"

| Name | Axis | Idea |
|---|---|---|
| Drill in | A page per section | A grouped list: each section is one row with a one-line summary ("Vaelor Ashbound · RuntimeDrift"). Tap opens that section's page with Save at the bottom. Familiar from phone settings; one section at a time. |
| Cards | Read, then edit in a sheet | Every section is a glass card showing its current values, read-only. Edit opens the DN-11 sheet on the phone (a panel in the side column on wide) with that section's form. You see everything at once and edit one thing at a time. |
| One page | Always editable | One long page, every field editable in place. A section that changed shows its own Save and Discard; nothing saves silently. A jump index: chips at the top on the phone, the side column on wide. |

If two end up too close, cut one and say so.

## Pages and states

Picker per PICKER.md, plus `page=settings|devices|notifications`,
`state=…` (one value per item below) and `theme=light|dark|system`.

### Settings (the variant axis)

Sections, from C2: **Identity** (public name, brand, portfolio and team URLs,
signature), **Legal name** (private), **Company footer** (registered name,
postal address, team line, past-client switch), **Offers** (name, price range,
day range; add, edit, remove, reorder), **Goals** (monthly targets) and
**Schedule** (time zone, quiet hours, send window).

1. **Loading**: a skeleton per section.
2. **First run**: nothing set. Each section says what it's for and who needs
   it ("Outreach can't send until Identity is set"), with "3 of 6 set" at the
   top. Modules get `NOT_SET`, never a silent default, so this screen matters.
3. **Ready**: everything set.
4. **Editing**: a changed section shows Save and Discard. Leaving with unsaved
   changes asks: "Keep editing" or "Discard changes".
5. **Invalid**: errors tied to their field, focus on the first one. Cases: a
   URL that isn't one, a signature over its limit, a price "from" above "to",
   an empty offer name.
6. **Saving, then saved**: Save shows it's working; "Saved" appears beside the
   section and fades. No toast for every save.
7. **Changed on another device** (`CONFLICT`): "This section changed on
   another device." Show the fields that differ, theirs beside yours, then
   "Use theirs" or "Keep mine" (sent again with the new `expectedVersion`).
8. **Offline**: the last loaded values show; editing still works, Save is off
   with "Needs a connection", and the edits wait until you're back online.
9. **Load failed**: run 1's error card with the request id.
10. **Legal name**: hidden until Show is tapped, with a lock line: "Only in
    proposals, contracts and invoices. Never on public pages." (See Open
    questions.)
11. **Offers**: add, remove with Undo (the row stays as "Removed · Undo" until
    you leave the page), move up and down with buttons (dragging is optional,
    never the only way). Prices are typed as money ("1,200") and stored as
    integer cents. No offers: an empty state with "Add an offer".
12. **Schedule**: a searchable time zone list; quiet hours that cross midnight
    say so ("22:00 to 07:00, overnight"); a send window that overlaps quiet
    hours gets a warning, not an error.

**Idea to keep or cut, wide only (the side column): a live preview.** As
Identity, Company footer or the signature change, the side column shows the
email footer a lead would see and a proof page's footer. The legal name never
appears in either, which shows the privacy rule instead of only stating it.
On the phone the preview sits under the section, collapsed.

### Sign-in and devices (shared)

13. **This device** first, then **other devices**: device name, browser and
    "Active 2 hours ago". Sign out one: no confirmation (signing in again
    undoes it); the row says "Signed out". Already gone: "That device was
    already signed out." **Sign out all other devices** at the end.
    Only this device: "Only this device is signed in."
14. **Passkeys**: name, added date, last used. Add (fake the system prompt
    with a timer, as in run 2), rename in place, remove with a confirmation
    that says what changes ("On that device you'll sign in with your password
    and a code"). Removing the last passkey says so in the confirmation.
15. **Password**: current and new (at least 12 characters, show/hide),
    "Sign out other devices" (see Open questions). Wrong current password.
16. **Two-factor**: always on for the password path (no switch to turn it
    off). "7 of 10 backup codes left"; 3 or fewer gets a warning. **Make new
    codes**: asks for the password, then shows the 10 codes once with Copy and
    Download (`.txt`); the old ones stop working, and the page says so first.
17. **Email**: change it; "Check the new inbox" until the link is opened; the
    old address keeps working until then.
18. **Confirm it's you**: a sensitive action (password, email, remove a
    passkey, new codes, sign out all other devices) on an old sign-in asks for
    the passkey first (Better Auth answers `SESSION_NOT_FRESH`). Cancel leaves
    everything as it was.
19. **Loading, offline, load failed**: as in Settings; actions are off with
    the reason when offline.

### Notifications (shared)

20. **This phone**: not asked yet ("Turn on notifications", then the
    browser's own prompt, faked with a timer); on; **blocked** (the steps to
    allow it again in the browser's site settings); **not supported** ("This
    browser can't show notifications. Install Driftnet first.").
21. **Per kind** (C5): drafts ready, reply received, payment received, job
    failed, system. Each switch shows an example of the push it sends
    ("8 drafts ready to approve"). Job failed and payment received say
    "Comes through quiet hours". Lead names never appear in the examples.
22. **Quiet hours**: a summary line linking to Settings → Schedule; while
    quiet: "Quiet until 07:00. Held notifications arrive as one summary."
23. **Send a test**: "Sent. It should arrive in a few seconds."; failed when
    the subscription expired ("This phone stopped getting notifications. Turn
    them on again.").
24. **Other devices that get notifications**, each with Remove.
25. **Saving, conflict, offline**: as in Settings.

## Rules (runs 1 and 2 hold; these add to them)

- **Forms**: real forms, labels, `autocomplete` where it applies (`name`,
  `organization`, `url`, `street-address`, `email`, `current-password`,
  `new-password`), errors tied to fields, Enter submits the section.
- **Switches**: native `<input type="checkbox" role="switch">` with classes
  (the Base UI switch breaks the CSP; see gotchas). Every switch has a visible
  label and states its effect, not just on/off.
- **Confirmations** only for what can't be undone (remove a passkey, new
  backup codes). Everything else acts at once and offers Undo or a way back.
- **Glass budget**: as run 1. Fields, switches and rows inside a card are not
  glass. The sheet (Cards) is the DN-11 sheet.
- **Motion**: page changes instant; "Saved" fades; the sheet uses DN-11's
  motion. Nothing moves under reduced motion except opacity.
- **Data**: the public identity is the real public one (Vaelor Ashbound,
  RuntimeDrift, runtimedrift.dev). Everything private is made up: legal name
  "Jordan Sample", company "Example Studio Ltd", address in "Larkhaven",
  invented prices and goals, time zone UTC, email `owner@example.com`.
  Devices are generic ("Android phone · Chrome", "Linux laptop · Firefox").
- **Dev only**: `/prototypes/account`, `notFound` outside DEV, unique strings
  in `PROTOTYPE_MARKERS` and the 404 loop, assets in `-shell/`.

## Verify before showing me

Run 2's list, at 360, 400, 400×500 (keyboard), 768, 1024, 1280 and 1440, on
all three pages:

1. `vp check` clean; `e2e/prototype.spec.ts` passes after `vp build`.
2. Console clean; axe 0 violations and 0 incomplete, both themes, phone and
   1280, every state.
3. Pixel test for text on cards, the sheet and the side column: every pair at
   or above its floor.
4. `impeccable@4.13.11 detect` at 400x869 and 1280x800; findings fixed or
   explained.
5. A keyboard-only walk: edit and save a section, hit a conflict, remove and
   undo an offer, remove a passkey, make new codes, toggle a kind, send a test.
6. Screenshots of each variant at 400 and 1280, both themes, sent to me.
   Close every browser and server when done.

## Hand back

- The picker URL and keys; the variant table (when right, its cost).
- A draft `screens.md` section 3: each state and what feeds it:
  `settings.get` / `settings.update` (`expectedVersion`, `CONFLICT`,
  `VALIDATION_FAILED`), `legal.get` / `legal.update`; `session.current`,
  `session.list`, `session.revoke`; Better Auth's `passkey.listUserPasskeys`,
  `passkey.addPasskey`, `passkey.update`, `passkey.delete`, `changePassword`
  (`revokeOtherSessions`), `changeEmail`, `twoFactor.generateBackupCodes`,
  `SESSION_NOT_FRESH`; `push.subscribe`, `push.unsubscribe`,
  `push.preferences.get` / `update`, `push.test`.
- Contract gaps found while building (for example: C1 has no "sign out all
  other devices"; Better Auth's `revokeOtherSessions` or a new
  `session.revokeOthers`), listed for DN-17, not decided here.

## Answers (owner, 2026-12-15Z)

1. Rename to "Sign-in and devices": **yes**.
2. Legal name hidden until Show: **no**. It shows like any other field (state
   10 keeps the lock line, without the Show button).
3. "Confirm it's you" after 15 minutes: **yes**.
4. Changing the password signs out other devices by default: **yes**.
5. Live preview: **yes**.

## Open questions (as asked)

1. **Rename More's "Sessions and devices" to "Sign-in and devices"** and put
   passkeys, password, backup codes and email there too? Recommended: **yes**.
   One place for "how I get in, and who is in".
2. **Legal name hidden until Show?** Recommended: **hidden**. It is the most
   private value in the app, and screenshots and screen sharing happen.
3. **"Confirm it's you" window**: how old may a sign-in be before a sensitive
   action asks for the passkey again? Better Auth's default is 1 day.
   Recommended: **15 minutes**. With a fingerprint it costs one touch.
   (Decided for real in DN-17; the prototype shows the prompt either way.)
4. **Changing the password signs out other devices by default?** Recommended:
   **yes, ticked**. You change a password because you worry someone has it.
5. **Keep the live preview idea?** Recommended: **keep**.

## Out of scope (other runs or modules)

- Jobs, Costs and the AI spend cap: run 4.
- The real Better Auth, settings and push wiring: DN-17 and later tasks.
- Offer copy and proof pages themselves: their own modules.
