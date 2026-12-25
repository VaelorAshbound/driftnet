### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:01:35Z
From DN-66's review: the index (status, created_at, id) of L3 isn't in any migration yet; the list needs it. Plain ascending columns: with desc() Drizzle writes NULLS LAST and Postgres sorts by hand for ORDER BY … DESC (foundation's job_runs_newest has that, too).
