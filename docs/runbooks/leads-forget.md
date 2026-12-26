# Runbook: "Forget old leads" failed

**What it is:** the job `leads.forget`, every night at 04:00 UTC. It deletes leads that nobody did
anything with for 90 days, and notes that were removed more than a day ago.

**Look here when:** your phone says that "Forget old leads" failed, or the Jobs screen shows it as
failed. It had tried three times by then.

**How bad is it?** Not urgent. Nothing was lost: it deletes in small steps, each one whole or not at
all. The next night does what is left. Leads only stay longer than they should.

## What to look at first

1. The Jobs screen: open the run, and read its code.
2. The logs (Cloudflare, Workers, driftnet, Observability), filtered by the run's id.

| You see | It means | Do |
|---|---|---|
| `leads.hash-key.missing` | the secret `LEAD_HASH_KEY` isn't there | `docs/runbooks/lead-hash-key.md`, "It is missing" |
| `foundation.db.failed` with `57014` | a question took longer than 10 seconds | nothing the first time; two nights in a row: look for `foundation.db.slow` with `leads.forget.find` |
| `foundation.db.failed` with another code | the database refused or couldn't be reached | the status page of Neon; then wait for the next night |
| it ran out of time | more leads than 300 seconds are enough for | nothing: what went is gone, the next night goes on |

## Is it working again?

The log has one `leads.forget.finished` a night, with how many went (`new`, `dismissed`) and how
many notes. The Jobs screen shows the same: "12 leads forgotten." or "Nothing to forget."
