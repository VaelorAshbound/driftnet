### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:38:06Z
lead.list has no hasQuestion yet: add it to LeadRow here (contract.ts, list/list.ts).

### 2026-12-26T00:25:12Z
phase: backlog -> build

### 2026-12-26T00:25:12Z
Server side first (the question on the page and the mark in the list wait for the prototype): table lead_not_same, same.refuse, questions in lead.get, hasQuestion in LeadRow. A question is never stored: SQL (same/questions.ts) picks the leads that share a key, compare() in identity/keys.ts gives the reasons, and a test holds the two against each other for each pair of 20+ leads. leads.question.asked is written after the transaction, for keys this transaction wrote (xmin) or, for the owner's change, for what wasn't asked before. Measured in PGlite, 20,000 leads with 40 names: a list of 25 about 50 ms, of 100 about 180 ms; the questions of a lead 4 ms. Dismissed leads are asked about too: a join can bring them back.

### 2026-12-26T04:29:29Z
Server side merged as #230, after a separate review and with every CI check green. The screen waits for the prototype.
