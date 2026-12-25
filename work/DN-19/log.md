### 2026-12-12T12:45:58Z
Created.

### 2026-12-24T09:24:53Z
From DN-17's reviews, to build here:
- a mail to the owner when a wrong code follows the right password: then somebody knows the password.
- "Sign out everywhere" also ends device trust (its records are in `verifications`).
- a longest life for a session, however often it is renewed.
- give the app's role back only the columns this needs: `accounts.password`, `users.email` and `users.email_verified` (DN-17 took `UPDATE` on both tables away), and narrow `two_factors` to the columns sign-in writes. A new authenticator needs `INSERT` and `DELETE` there.
- the reset request joins Turnstile's endpoints and the endpoint list in `src/server/auth.ts`; the reset page opens in `src/server/entry.ts` without a sign-in; the link's lifetime is short.
- `docs/runbooks/sign-everyone-out.md` points to the devices screen once it exists.

### 2026-12-24T14:56:54Z
From DN-18: (1) mail the owner when a passkey is added or removed; (2) removing a lost phone's passkey doesn't end its session: the devices card must offer that; (3) TanStack Query comes with session.list; (4) a passkey's 'last used' has no column; the design asks for it.

### 2026-12-24T16:08:56Z
From DN-18's review: session-watch.ts may ask session.current with the old cookie while 'Confirm it's you' replaces it; the late answer then clears the new cookie (server half proven). Rare: it only asks after five minutes away. Rule it out when TanStack Query comes in.

### 2026-12-24T17:29:52Z
phase: backlog -> build

### 2026-12-24T17:32:30Z
Step 1, sessions: session.list, revoke and revokeOthers as our own procedures (Better Auth's list hands out tokens and its revoke wants one). Signing a device out ends every device trust. revokeOthers needs a sign-in of the last 15 minutes (new shared code SESSION_NOT_FRESH). One sign-in lasts 30 days at most (owner).

### 2026-12-24T20:01:36Z
Cards on Sign-in and devices (branch feat/dn-19-cards): signed-in devices, password, backup codes, email, and Confirm it's you for all of them. Decisions: (1) TanStack Query not yet: about 13 kB in the router would break the 160 kB budget of /sign-in (159.8 now), and two reads on one lazy page don't need it; it comes with the first real list. (2) A new sign-in waits for what was asked with the old cookie and holds later questions back (ui/cookie-turn.ts), so a late 'signed out' can't clear the new cookie. (3) sign-in files cut in parts (#143) and the mutation test in eight parts (#141): the limit and the 70% stayed. (4) New backup codes are saved through a blob, never a data: link, which would stay in the list of downloads. Accepted: session.revoke one by one needs no fresh sign-in; no total limit on guesses at the current password, only a rate limit.

### 2026-12-24T22:57:11Z
Merged: #137 to #151, 19 checks green on each, reviewed by a separate agent. Evidence: e2e account.spec (reset, change-email with both mails, the other device signed out in two browser contexts); the procedure-kind test refuses a planted unchecked procedure; mail.sent, mail.failed and session.revoked asserted with expectLogged, without addresses. Accepted knowingly: a question that hangs over 5 s can still clear a new cookie; no total limit on guesses at the current password, only a rate limit; revoking one device needs no fresh sign-in. No real mail has been sent: that waits for the owner's Resend key and MAIL_FROM.

### 2026-12-24T22:57:11Z
phase: build -> done
