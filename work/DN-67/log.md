### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:13:04Z
Built test-first. moves.ts: every pair of module moves in a table; move.ts: moveLead, the lead locked first; events.ts: addLeadEvent, unique (called_with_id, type, key), other content refused. New column leads.contacted_by (a module or the owner; never given out), checked together with contacted_at. A move's key in the timeline is the lead's new version. check:task 0, 3716 tests, changed lines 47/47; test/db/leads-status.test.ts 4/4 on the dev branch.
