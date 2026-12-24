# Runbook: sign everyone out

**When:** a phone or laptop is lost, or a sign-in in the log wasn't yours
(`foundation.sign-in.succeeded` in Workers Observability).

A lost device that is signed in, or that you ticked "Trust this device" on, stays so: signing out
elsewhere doesn't change it. Until the devices screen exists (DN-19), do it in the database.

1. Open the Neon console, project `driftnet`, branch `main`, SQL Editor. It works on a phone.
2. Run:

   ```sql
   DELETE FROM sessions;
   DELETE FROM verifications;
   ```

   The first ends every sign-in: the next request for data is refused, on every device. The
   second ends "Trust this device" everywhere, so the password alone isn't enough any more.
3. Sign in again on the devices you have.

**If the lost phone had the authenticator app:** sign in with a backup code. A new authenticator
can't be added yet (DN-19). Until then the account is made again: as `driftnet_owner`, `DELETE
FROM users;` (its sessions, password and codes go with it), then `pnpm owner:create`.

**If the password may be known too:** make the account again in the same way.
