### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:50:48Z
phase: backlog -> build

### 2026-12-25T23:50:48Z
Server side first (the page waits for the prototype): lead.get, lead.sightings, lead.timeline. The schemas of Lead and StoredSighting are in contract.ts now, as L2 says; index.ts hands their types on. sightings and timeline of a lead that is gone answer NOT_FOUND. Left for their own tasks: notes (DN-74), questions (DN-76), joined and the old id (DN-77: lead/lead.ts, leadOf), leavesAt (DN-80). The route and its line in foundation's places.ts come with the page: places.test.ts compares it with the route tree.

### 2026-12-26T04:29:29Z
Server side merged as #227, after a separate review and with every CI check green. The screen waits for the prototype.

### 2026-12-26T05:40:21Z
From the review of DN-64: refusal() (foundation/ui/rpc-call.ts) turns a refused input into { kind: wrong } and drops the field and the reason the server gives ("This isn't a website.", "A lead has room for 100 notes."). The first screen of Leads with a form has to pass them on.
