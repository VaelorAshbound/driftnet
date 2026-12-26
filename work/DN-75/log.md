### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:10:36Z
From DN-66's review: whoever writes an identity key must lock the lead first, and ask what it has in a statement after the lock (READ COMMITTED: a subquery beside the lock reads from before the wait). Otherwise two at once give one lead two identities.

### 2026-12-26T00:16:21Z
phase: backlog -> build

### 2026-12-26T00:16:21Z
Server side first (the form and the menu wait for the prototype): lead.update. Another website becomes the lead's identity and the one before a hint; an address or an account that is an identity stays one (ADR 0014). The open question is settled: a website the owner takes away stays away (leads.has_no_website), no later sighting fills it. Two that want one site at the same moment: the index decides (onceMoreIfSecond), test/db/leads-update.test.ts 2/2 on the dev branch. The owner's statuses are DN-70's setStatus. Left for DN-79: deleted-on-request.

### 2026-12-26T04:29:29Z
Server side merged as #229, after a separate review and with every CI check green. The screen waits for the prototype.
