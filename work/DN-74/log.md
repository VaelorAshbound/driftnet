### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:47:43Z
AddLead has no note yet: add it here (contract.ts, record/add.ts, and the payload of the claim).

### 2026-12-26T00:12:35Z
phase: backlog -> build

### 2026-12-26T00:12:35Z
Server side first (the notes on the page wait for the prototype): table lead_notes, note.save, note.remove, the notes in lead.get and the note in lead.add. Every write locks the lead first. A note that was removed answers CONFLICT to a change; an undo works for a day (24 hours) and not as the 101st. A note on a known lead that has 100 refuses the whole entry, and the same form can be sent without it. Races on the dev branch, test/db/leads-notes.test.ts: 4/4. Left for the screen: the choice Settings gives after a CONFLICT, and what was typed surviving an error.

### 2026-12-26T04:29:29Z
Server side merged as #228, after a separate review and with every CI check green. The screen waits for the prototype.

### 2026-12-26T05:40:21Z
From the review of DN-64: refusal() (foundation/ui/rpc-call.ts) turns a refused input into { kind: wrong } and drops the field and the reason the server gives ("This isn't a website.", "A lead has room for 100 notes."). The first screen of Leads with a form has to pass them on.
