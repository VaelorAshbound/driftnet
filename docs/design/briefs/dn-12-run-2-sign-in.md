# DN-12 run 2 of 4: sign-in

Brief for `/prototype`. Read with: `AGENTS.md`, `CONSTRAINTS.md`,
`docs/design/tokens.md` (version 1.1), `SPEC-foundation.md` section 1 (Sign-in) and
C1, `wi show DN-17`, the run 1 brief (`dn-12-run-1-shell.md`) and
`docs/design/screens.md` section 1.

## The one thing

How the owner gets into Driftnet on the phone and on a laptop: passkey first
(fingerprint), email + password + TOTP as the fallback, and every way that can go
wrong. One owner, sign-up closed, so there is no "create account" anywhere.

The look is decided (tokens 1.1, run 1). Sign-in sits outside the shell: no tab
bar, no menu, the wallpaper behind one glass card. Variants differ in **flow**:
how much is on screen before the owner acts.

## Variants: 3, each a different answer to "what do I see first"

| Name | Axis | Idea |
|---|---|---|
| Touch | Passkey only | One large "Sign in with your passkey" button and "Last signed in with passkey". A small "Use email and password" link opens the password form in the same card. Fastest for the daily case. |
| One field | Email first | An email field (`autocomplete="username webauthn"`), so the browser offers the passkey in its autofill list as soon as the field is focused (Conditional UI). Continue: passkey prompt, or password if there is no passkey here. Familiar from big sign-in pages. |
| Both | Nothing hidden | Passkey button on top, "or", then email + password below, on one card. Nothing to discover; more to read. |

If two end up too close, cut one and say so.

## Screens and states every variant shows

Picker per PICKER.md, plus `theme=light|dark|system` and `state=…` (one value per
item below), like `/prototypes/frame`.

1. **Ready**: the variant's first screen. The Driftnet wordmark above the card.
   "Last signed in with passkey" (or "with password") when known.
2. **Waiting for the passkey**: the system prompt is open; the card says what is
   happening and offers Cancel. Fake the system prompt with a short timer; never
   draw a fake OS dialog.
3. **Passkey cancelled or failed**: "Nothing changed. Try again, or use your
   password." Not an error colour: cancelling is normal.
4. **No passkey on this device** (a new laptop): say so in one line and offer
   the password path.
5. **Password step**: email (`username`), password (`current-password`, a
   show/hide button), "Forgot password?".
6. **Code step** (after a correct password): a 6-digit code field
   (`one-time-code`, numeric keyboard, paste works), "Trust this device for 30
   days" (default: see Open questions), "Use a backup code instead".
7. **Backup code step**: one field, a line saying each code works once.
8. **Wrong details**: "Email or password is wrong." Never says which one
   (no account probing). Wrong code: "That code didn't work. Codes change every
   30 seconds."
9. **Too many tries**: "Too many tries. Try again in 4 minutes." The time counts
   down from the 429's retry time; the submit button is off with that reason.
10. **Human check**: Turnstile is invisible most of the time. When it asks, a
    clearly marked placeholder box sits in the card (the real widget can't load
    in the prototype: CSP and a third party).
11. **Offline**: "Signing in needs a connection." The buttons are off with that
    reason; nothing else breaks.
12. **Forgot password**: email field, then always the same answer: "If that's
    your email, a reset link is on its way." Then **set a new password** (link
    page), and **link expired or already used**.
13. **Signed out**: after "sign out this device" from another device, or an
    expired session: "You were signed out on this device." above the Ready
    screen, once.
14. **After a password sign-in on a device without a passkey**: offer "Use your
    fingerprint next time?" (Add passkey / Not now) before Today. Run 3 owns the
    passkey list; this is only the nudge. (Idea to keep or cut.)
15. **Success**: straight to Today, no splash or celebration (used daily).

Every step has a way back to the previous one, and Escape cancels a waiting
passkey.

## Rules (run 1's rules hold; these add to them)

- **Forms**: real `<form method="post">` with labels, `autocomplete` on every
  field, no paste blocking, errors tied to their field (`aria-invalid`,
  `aria-describedby`) and focus moved to the first one. Submit stays enabled
  while typing; it turns off only for a stated reason (sending, too many tries,
  offline). Enter submits.
- **Wording**: no "Login", "Oops" or "Invalid credentials". Plain sentences
  that say what happened and what to do next.
- **Phone**: 400×869 with safe areas, and with the keyboard open (test at
  400×500): the field you are typing in and its button stay visible.
- **Wide**: the same card, centred, 400px wide. Nothing else on screen but the
  wordmark and the wallpaper.
- **Glass budget**: the card is one surface; fields and buttons inside it are
  not glass.
- **Motion**: steps swap instantly. Only the waiting state may pulse, and not
  under reduced motion.
- **Data**: made up. The email shown is `owner@example.com`. Never the real
  name or email.
- **Dev only**: `/prototypes/sign-in`, `notFound` outside DEV, its unique
  strings added to `PROTOTYPE_MARKERS`, assets inside `-shell/` or a new `-`
  folder.

## Verify before showing me

Run 1's list, at 360, 400, 400×500 (keyboard), 768, 1024, 1280 and 1440:

1. `vp check` clean; `pnpm exec playwright test e2e/prototype.spec.ts` passes.
2. Console clean; axe 0 violations and 0 incomplete, both themes, phone and 1280.
3. Pixel test for text on the card: every pair at or above its floor.
4. `impeccable@4.13.11 detect` at 400x869 and 1280x800, findings fixed or
   explained.
5. A keyboard-only walk through every step (screenshot each).
6. Screenshots of each variant at 400 and 1280, both themes, sent to me. Close
   every browser I opened when done.

## Hand back

- The picker URL and keys; the variant table (when right, its cost).
- A draft `screens.md` section 2: each state and what feeds it:
  `signIn.passkey` (with `autoFill`), `signIn.email`,
  `twoFactor.verifyTotp` (`trustDevice`), `twoFactor.verifyBackupCode`,
  `requestPasswordReset`, `resetPassword`, `passkey.addPasskey`,
  the last-login-method plugin, Better Auth's 429 for too many tries,
  `session.current` for the signed-out notice.

## Open questions (answer with the approval)

1. "Trust this device for 30 days" on the code step: ticked or unticked by
   default? Recommended: **unticked**. Ticked means a stolen password plus that
   device skips the code for a month.
2. Keep state 14 (the "use your fingerprint next time" nudge)? Recommended:
   **keep**. It moves you from the weaker path to the stronger one.

## Out of scope (other runs or modules)

- Managing passkeys, sessions and devices: run 3.
- Changing email or password, email verification: run 3 (Settings).
- The real Better Auth wiring: DN-17.
