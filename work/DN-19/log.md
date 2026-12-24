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
