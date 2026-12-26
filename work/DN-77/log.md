### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:10:36Z
From DN-66's review: whoever writes an identity key must lock the lead first, and ask what it has in a statement after the lock (READ COMMITTED: a subquery beside the lock reads from before the wait). Otherwise two at once give one lead two identities.

### 2026-12-25T23:10:36Z
From DN-66's review: after waiting for a lock, findLead has the lead id from before the wait. It must check then whether that lead was joined into another.

### 2026-12-25T23:50:48Z
lead/lead.ts: leadOf is the one place that has to follow an old id to the lead that stayed.

### 2026-12-26T00:12:35Z
Notes: saveNote and removeNote (notes/notes.ts) must follow an old id to the lead that stayed; removeNote locks the lead it read before the wait, so ask again after the lock. lead_notes has came_with_id for taking apart.

### 2026-12-26T00:16:21Z
leads.has_no_website (DN-75): a lead whose website the owner took away gets none from the other one when they are joined, and taking apart puts the mark back.

### 2026-12-26T00:25:12Z
From DN-76: after a join lead_not_same must count for the lead that stayed, and taking apart writes one. askedOf (same/questions.ts) reads lead_keys.lead_id, so joined leads don't ask by themselves.

### 2026-12-26T02:03:55Z
Review round 1: 4 required findings in taking apart and locking, 1 in the replay, 2 missing tests; all fixed test-first (e5b3a2c, 7900ac1, 806ff99), 19 mutants caught, ADR 0016. check:task 0: 3,988 tests, 300/300 changed lines. test/db leads-join 3/3, leads-apart 2/2. PRs #232-#236. Round 2 asked. Open for the owner: does 'not the same' said while two were joined count for both after taking apart? Now it stays with the one that stayed.

### 2026-12-26T04:29:29Z
Done. Reviewed by a separate agent until it approved; merged as #232 to #236, each with 19 green checks, the db job included. Per branch: check:task 0 (3,939 / 3,953 / 3,993 tests). ADR 0016 has why joining can be undone.

### 2026-12-26T04:29:29Z
phase: backlog -> done
