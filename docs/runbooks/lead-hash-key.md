# Runbook: the key of the deleted leads

**What it is:** `LEAD_HASH_KEY`, a secret of the Worker. When a lead is deleted, Driftnet keeps a
hash of its website, address and so on, made with this key. With it, Driftnet recognises who was
deleted and doesn't let them back in. Without the key the hashes say nothing.

**Look here when:** the log says `leads.hash-key.missing`, or nothing can be recorded, added by hand,
given a website or deleted. That is on purpose: without the key, somebody who asked to be deleted
could come back.

## Set it for the first time

Before the first deploy that has the leads module.

1. Make one in a normal terminal, never in a chat: `openssl rand -base64 32`
2. Save it in your password manager, as "Driftnet LEAD_HASH_KEY".
3. `pnpm exec void secret put LEAD_HASH_KEY --platform cloudflare`, and paste it.

## It is missing

1. Take it from the password manager and do step 3 above. Nothing was lost meanwhile: what a source
   found is sent again.

## It is lost

There is no way to get it back, and the old hashes are worth nothing without it.

1. Make a new one, as above.
2. Whoever asked to be deleted isn't recognised any more. Their requests are in your mail: when a
   source brings one of them back, delete that lead again, with "They asked for it".
3. The old hashes can stay. They hold nothing readable.

**Never change it without need:** a new key forgets everybody who was deleted.
