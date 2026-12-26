### 2026-12-26T06:16:52Z
Created.

### 2026-12-26T06:22:36Z
phase: backlog -> build

### 2026-12-26T06:22:36Z
First step: a test's database is emptied instead of made anew (test/support/database.ts). An event trigger in Postgres writes down when a test changes a table, function or right; then the migrations run again. 11 tests in test/database.test.ts say what stays true; 9 of the first 10 passed with the old helper too. check:task on the laptop: 150 s -> 120 s (4,126 tests). Next: a fourth e2e part.
