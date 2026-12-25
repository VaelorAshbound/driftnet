# Runbook: go back to an earlier version

**When:** the live app is broken after a deploy, and the fix isn't minutes away.

1. Find the version to go back to: the Worker's Deployments page in the Cloudflare dashboard. It
   works on a phone.
2. `pnpm exec void project rollback <version> --platform cloudflare`

   Cloudflare can refuse this once a secret was set or changed after that version (error 10220).
   Then deploy the old commit again. In a new worktree of it: `pnpm install`, set
   `CLOUDFLARE_ACCOUNT_ID` (the lock file with it is not in git), and `pnpm exec void deploy
   --platform cloudflare --skip-migrations`. It runs with the secrets of now.
3. **Leave the database as it is.** Every migration so far only adds, or changes rights that the
   earlier version doesn't use. Never undo one by hand.
4. Going back to a version from before the background jobs (DN-21)? Look at the Worker's Settings,
   Triggers, in the dashboard. The hourly cron (`7 * * * *`) and the consumer of the queue
   `driftnet-jobs` can stay behind, calling code that isn't there: remove both. No run is lost:
   they are rows in `job_runs`, and the next deploy brings both back.
   From before the notifications (DN-23)? Runs of `foundation.quiet-summary` and
   `foundation.tell-job-failed` that still wait end as failed there (`UNKNOWN_JOB`). What quiet
   hours held is told within an hour of the next deploy, unless it is older than two days.
5. Going back to a version from before the passkeys (DN-18)? Every device is signed out, and
   passkeys don't work there: sign in with the password and a code.
6. `pnpm live-check`. Its check of the build in `dist/` fails, as it should: that is the newer one.
