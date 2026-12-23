### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T13:03:15Z
Stable oRPC is 1.17.3 (2.0 beta): put status on each error definition in a shared map spread into .errors(); spec C0 corrected in DN-4. Hono 4.13.24 (Void 1.14 depends on hono ^4).

### 2026-12-23T17:03:57Z
phase: backlog -> build

### 2026-12-23T17:11:22Z
Built on oRPC 1.17.4 (2.x is still beta). Decisions: the logger needs three-part names, so foundation.rpc.failed / foundation.rpc.completed instead of rpc.error / rpc.call. One handler-level interceptor turns every error into a C0 code; only declared data leaves. Same-origin POST only, 256 KiB, at most 20 issues. Cursors are not signed (owner only, parameterised queries); paged tables use timestamptz(3). New dependency-cruiser rule: a contract.ts imports no server code (planted node:fs, @orpc/server and ./log.ts: 3 errors; clean: 0).

### 2026-12-23T17:11:22Z
Checked: CONSTRAINTS_BASE=origin/main pnpm check:task exit 0 (1437 tests, changed lines 72/72); vp build 0, largest route 146.5 kB (unchanged); e2e built-worker 5, shell 28 passed. In workerd with a throwaway procedure (not committed): valid 200, bad input, broken JSON, 300 kB known and chunked, tampered cursor 422, bug 500 INTERNAL, GET 404, cross-site 403, unknown 404. Open: router is empty until DN-19. Next: DN-16.

### 2026-12-23T17:11:22Z
phase: build -> review

### 2026-12-23T17:31:12Z
Separate review (36741e2): 4 required, all fixed: POST only (.all ran the procedure for PUT, HEAD…), cursor times end in 5138 (Postgres refuses 5-digit years), ids branded on both sides and Id<never> for the cursor, a test for the INTERNAL guard. Also fixed: texts of issues cut at 200, record keys not logged, Origin check for browsers without Sec-Fetch-Site, router typed so a missing context won't compile, src/lib can't import Node or @orpc/server, a thrown non-Error is logged without its fields (was on main). 14 planted breaks, all caught. Not done: oRPC's default text for a raw new ORPCError(code); throw errors.CODE() instead.

### 2026-12-23T17:38:27Z
Split for the 1000-line limit: #103 (ids and pages, 243 lines, base main) and #102 (the typed API, stacked on it). Merge #103 first, then merge main into feat/dn-15-contracts and merge #102. Checked after the review's fixes: check:task 0 on both (1392 and 1461 tests, changed lines 26/26 and 86/86); vp build 0, 146.5 kB; e2e built-worker 5, observability 2, security-headers 7; built Worker: other methods 404, other sites 403.

### 2026-12-23T18:22:19Z
Merged: #103 (57d5583) and #102 (0d4cee0), GitHub 10/10 on both. Not deployed: nothing in the app uses /api/rpc yet; it goes along with the next visible change. Next: DN-16 (idempotency keys).

### 2026-12-23T18:22:19Z
phase: review -> done
