# Runbook: go back to an earlier version

**When:** the live app is broken after a deploy, and the fix isn't minutes away.

1. Find the version to go back to: the Worker's Deployments page in the Cloudflare dashboard. It
   works on a phone.
2. `pnpm exec void project rollback <version> --platform cloudflare`
3. **Leave the database as it is.** Every migration so far only adds, or changes rights that the
   earlier version doesn't use. Never undo one by hand.
4. Going back to a version from before the background jobs (DN-21)? Look at the Worker's Settings,
   Triggers, in the dashboard. The hourly cron (`7 * * * *`) and the consumer of the queue
   `driftnet-jobs` can stay behind, calling code that isn't there: remove both. No run is lost:
   they are rows in `job_runs`, and the next deploy brings both back.
5. Going back to a version from before the passkeys (DN-18)? Every device is signed out, and
   passkeys don't work there: sign in with the password and a code.
6. `pnpm live-check`. Its check of the build in `dist/` fails, as it should: that is the newer one.
