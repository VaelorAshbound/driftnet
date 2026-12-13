### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T09:25:19Z
From the DN-6 PR #25 review (deferred here): when the shell adds dynamic routes (e.g. /leads/$id), e2e/a11y.spec.ts SCREENS needs a sample URL per route pattern (the coverage guard lists patterns, page.goto needs a real path). Also consider one shared screen list for a11y.spec.ts and csp.spec.ts.
