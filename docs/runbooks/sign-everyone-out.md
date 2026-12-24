# Runbook: sign everyone out

**When:** a phone or laptop is lost, or the log shows a sign-in that wasn't yours
(`foundation.sign-in.succeeded` in Workers Observability).

A lost device that is signed in, or that you ticked "Trust this device" on, stays so: signing out
elsewhere doesn't change it. And whoever can unlock it signs in again with its passkey.

## You can still sign in

On any device of yours: More, Sign-in and devices. It works on a phone.

1. **Signed-in devices:** Sign out beside the lost one. That also ends "Trust this device"
   everywhere. Not sure which one it is: Sign out all other devices.
2. **Passkeys:** Remove the lost device's, or whoever can unlock it signs in again.
3. **Somebody may know your password?** Change password, with "Sign out my other devices" ticked.
4. **The lost phone had the authenticator app?** Two-factor, Make new codes, and keep them. Then
   "Make the account again" below, soon: a new authenticator can't be added yet.

## You can't, or the app is down

In the database:

1. Open the Neon console, project `driftnet`, branch `main`, database `driftnet`, SQL Editor. It
   works on a phone.
2. Run all three lines, in this order:

   ```sql
   DELETE FROM passkeys;
   DELETE FROM verifications;
   DELETE FROM sessions;
   ```

   The first takes away every passkey, also the ones on the devices you still have: add those
   again under More, Sign-in and devices. The second ends "Trust this device" everywhere, so the
   password alone isn't enough any more. The third ends every sign-in: the next request for data is
   refused, on every device.
3. Was it a sign-in that wasn't yours? Look at `method` in its log line:
   - `password`: somebody knows your password. Go on with "Make the account again".
   - `passkey`: somebody can unlock one of your devices, or the password manager that keeps your
     passkeys. Or they knew your password and added a passkey of their own. Change that PIN or
     that manager's password, and go on with "Make the account again".

   Otherwise sign in again on the devices you have.

**If the lost phone had the authenticator app:** sign in with a backup code. A new authenticator
can't be added yet, so make the account again soon.

## Make the account again

For a password somebody knows, or a new authenticator. At the laptop:

1. In the same SQL Editor, as `driftnet_owner`: `DELETE FROM users;`. The sessions, the password,
   the codes and the passkeys go with it, nothing else does.
2. In a normal terminal in the project. Without the first part the command works on the
   development database, and the live app stays without an account:

   ```sh
   MIGRATE_DATABASE_URL="$(neon connection-string main --project-id <id> \
     --role-name driftnet_owner --database-name driftnet)" pnpm owner:create
   ```

   `neon projects list` shows the id. Use a password you never had.
3. Sign in on the live app with the new password and a code.
