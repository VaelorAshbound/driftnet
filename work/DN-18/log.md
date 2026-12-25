### 2026-12-12T12:45:58Z
Created.

### 2026-12-24T14:09:03Z
phase: backlog -> build

### 2026-12-24T14:37:44Z
Owner decision (2026-12-24): on the sign-in page the passkey's button goes below the password form, not above it: that is where the thumb is on a phone. The prototype had it on top.

### 2026-12-24T14:39:37Z
Correction: I read the owner wrong. The form stays as it was, with the passkey's button on top. What moves down is the fingerprint on 'Check your device': to where the phone's own reader is, as the ring on its lock screen (centre 24% above the bottom of the screen).

### 2026-12-24T14:56:54Z
Passkeys card on /more/devices: add, rename, remove, confirm it's you. ADR 0009. Unit 37 + 33 server, browser 190, e2e passkey 5/5 on both sizes, sign-in 3/3 (phone), a11y 38/38, built-worker 5/5. JS: /sign-in 158.0 kB, /more/devices 153.5 kB (limit 160).

### 2026-12-24T15:17:05Z
Built, local only (branch feat/dn-18-passkey, not pushed). check:task passes (1990 tests, changed lines 99.3%, project 99.6%); browser tests of sign-in, devices, field, drawer, kit pass; e2e: passkey 5/5, shell 28/28, a11y 38/38 on both sizes (a11y chromium before the last fix), sign-in 3/3, auth 4/4, safe-area 8/8, guard 4/4, csp 8/8. Found by shell.spec: a long name ran out of the card (fixed, test added). Open: simplification, separate review, PRs under 1000 lines, mutation (CI), deploy with the passkeys migration (owner sees the SQL first), owner's device check. Desktop: Firefox on Linux only takes USB keys; Chromium browsers show a QR code for the phone's passkey.

### 2026-12-24T16:08:56Z
Simplified, then reviewed by a separate agent: no way in for a stranger, six findings to fix, all fixed with tests: a passkey's challenge cookie no longer passes for the password's or the session's (500s, a held lock, free queries); expired challenges are cleared; runbook removes passkeys too; the queue test proves the queue; the status line is there for screen readers before its words. Also: offers after reconnecting, no endless wait for the offer, a lost answer's passkey shows up. 18 mutations tried on the new tests, 18 caught.

### 2026-12-24T16:21:32Z
Second look by the same reviewer at the fixes only: all six closed, code ready to merge; one wrong line in the runbook and three small glitches of the fixes themselves (a blink of the connection closed an open prompt, a late list closed another dialog, a timer outlived the page), fixed with tests. Next: PRs under 1000 lines, CI with mutation, then the deploy with the passkeys migration.

### 2026-12-24T16:55:56Z
Split into seven stacked pull requests, #129 to #135, each under 1000 lines and checked on its own. GitHub found one spec I had not run locally: columns.spec.ts expected a lone card in the middle of Sign-in and devices, which has content now. Content screens (that one and More) have a check of their own place instead: 84px, right under the top bar.

### 2026-12-24T22:57:11Z
Merged: #129 to #135. Left: the deploy (the owner's login) and the owner's check on the Xiaomi and the desktop.

### 2026-12-25T02:58:29Z
#177 merged: two dialog tests waited for the fade to end; CI on main green (b74610a).

### 2026-12-25T12:02:45Z
Closed by the owner without the desktop check: the phone's fingerprint works in production, e2e covers desktop Chrome with a virtual authenticator, password and code remain.

### 2026-12-25T12:02:45Z
phase: build -> done
