### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:01:35Z
From DN-66's review: the index (status, created_at, id) of L3 isn't in any migration yet; the list needs it. Plain ascending columns: with desc() Drizzle writes NULLS LAST and Postgres sorts by hand for ORDER BY … DESC (foundation's job_runs_newest has that, too).

### 2026-12-25T23:38:06Z
phase: backlog -> build

### 2026-12-25T23:38:06Z
Server side first (the owner's plan for the night; the screen waits for the prototype): contract.ts, lead.list, lead.overview, index leads_in_view, wired into src/server/api.ts with an empty list of sources (src/server/leads.ts). Left for their own tasks, as additions to LeadRow: hasQuestion (DN-76), leavesAt (DN-80). A view of two statuses is one query, so a lead that moves meanwhile can't show twice. Search without an index of its own: with 20,000 leads and 60,000 sightings in PGlite, 2 to 14 ms.

### 2026-12-25T23:54:10Z
Review round 1 by a separate agent: two Required, both fixed, tests first. A view of two statuses reads the index once for each (union all, Merge Append, no sort); names are kept in NFC, or a search missed them. Also taken: the page starts at its place in the index (pair comparison), a site with special letters is found, a pasted tab in the search, and tests for the backslash, equal times over two statuses and the title before the text.

### 2026-12-26T04:29:29Z
Server side merged as #224, after a separate review and with every CI check green. The screen waits for the prototype.
