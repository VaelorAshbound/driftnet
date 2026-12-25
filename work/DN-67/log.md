### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:13:04Z
Built test-first. moves.ts: every pair of module moves in a table; move.ts: moveLead, the lead locked first; events.ts: addLeadEvent, unique (called_with_id, type, key), other content refused. New column leads.contacted_by (a module or the owner; never given out), checked together with contacted_at. A move's key in the timeline is the lead's new version. check:task 0, 3716 tests, changed lines 47/47; test/db/leads-status.test.ts 4/4 on the dev branch.

### 2026-12-25T23:21:08Z
Review round 1 by a separate agent: clean to merge. Its four optional points taken: the url check refuses control characters (a browser drops a tab: /<tab>/evil.example is another site), tests for rules no test held, text cut inside an emoji stays the same line, a deletion at the same moment (DB test). created_at of a line is clock_timestamp(). test/db/leads-status.test.ts 5/5 on the dev branch, whose constraint was corrected too.

### 2026-12-25T23:34:16Z
Review round 2: clean to merge (f6d2a0a). The dev branch's default of lead_events.created_at was corrected too.

### 2026-12-25T23:52:11Z
Done: merged as #221, 19 checks green. pnpm check:task (3,722 tests), test/db/leads-status.test.ts 5/5, two review rounds, the second clean.

### 2026-12-25T23:52:11Z
phase: backlog -> done
