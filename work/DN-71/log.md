### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:10:36Z
From DN-66's review: whoever writes an identity key must lock the lead first, and ask what it has in a statement after the lock (READ COMMITTED: a subquery beside the lock reads from before the wait). Otherwise two at once give one lead two identities.

### 2026-12-25T23:47:43Z
phase: backlog -> build

### 2026-12-25T23:47:43Z
Server side first (the sheet waits for the prototype): lead.add. claim() is in the same transaction as the writes; onceMoreIfSecond (record.ts) is shared with recordSightings. An entry on a known lead is a sighting of the source leads.by-hand. A lead that comes back from dismissed goes to new, with its line in the timeline. Left for their own tasks: note (DN-74), deleted-on-request and the tombstones (DN-79). Races on the dev branch, test/db/leads-add.test.ts: 2/2.

### 2026-12-26T04:29:29Z
Server side merged as #226, after a separate review and with every CI check green. The screen waits for the prototype.
