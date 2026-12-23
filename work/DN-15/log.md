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
