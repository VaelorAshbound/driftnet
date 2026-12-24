# Runbook: sign everyone out

**When:** a phone or laptop is lost, or the log shows a sign-in that wasn't yours
(`foundation.sign-in.succeeded` in Workers Observability).

A lost device that is signed in, or that you ticked "Trust this device" on, stays so: signing out
elsewhere doesn't change it. Until the devices screen exists (DN-19), do it in the database.

1. Open the Neon console, project `driftnet`, branch `main`, database `driftnet`, SQL Editor. It
   works on a phone.
2. Run both lines, in this order:

   ```sql
   DELETE FROM verifications;
   DELETE FROM sessions;
   ```

   The first ends "Trust this device" everywhere, so the password alone isn't enough any more.
   The second ends every sign-in: the next request for data is refused, on every device.
3. Was it a sign-in that wasn't yours? Then somebody knows your password: go on with "Make the
   account again". Otherwise sign in again on the devices you have.

**If the lost phone had the authenticator app:** sign in with a backup code. A new authenticator
can't be added yet (DN-19), so make the account again soon.

## Make the account again

For a password somebody knows, or a new authenticator. At the laptop:

1. In the same SQL Editor, as `driftnet_owner`: `DELETE FROM users;`. The sessions, the password
   and the codes go with it, nothing else does.
2. In a normal terminal in the project. Without the first part the command works on the
   development database, and the live app stays without an account:

   ```sh
   MIGRATE_DATABASE_URL="$(neon connection-string main --project-id <id> \
     --role-name driftnet_owner --database-name driftnet)" pnpm owner:create
   ```

   `neon projects list` shows the id. Use a password you never had.
3. Sign in on the live app with the new password and a code.
