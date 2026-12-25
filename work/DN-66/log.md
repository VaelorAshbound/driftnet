### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T22:44:02Z
Built on feat/dn-66-record. Decisions: (1) one transaction for each sighting, two unique indexes decide a race, who comes second starts over (5 tries). (2) Look-up and last writes are one statement each: others wait for a lead as long as one records it. (3) LeadsAccess and Source are types and an argument here; src/server puts the real ones together with the first procedure that needs them (DN-69: sources, DN-79: hash key and its check), since nothing in the app calls recordSightings yet. (4) In test/db/leads.test.ts the limit of a query is 50 s: twenty calls stand in one line there.

### 2026-12-25T23:10:36Z
Review rounds 1 to 3 by a separate agent: clean. Round 1: three rules without a test, a lead without an identity never got one. Round 2: two runs at once could give one lead two identities (read beside the lock); fixed, held by a trigger test. Accepted: a very rare deadlock of three calls with one item, where sending the batch again is right. 76612f1: check:task 0, 3676 tests, changed lines 68/68; test/db/leads.test.ts 4/4 on the dev branch before the last fix, CI's db job after it.

### 2026-12-25T23:40:12Z
Merged as #218 and #219, all 19 checks green on both.

### 2026-12-25T23:52:11Z
Done: merged as #218 and #219. pnpm check:task (3,676 tests), test/db/leads.test.ts 4/4 as the app role on the dev branch, and CI's db job on its own branch, all green.

### 2026-12-25T23:52:11Z
phase: backlog -> done
