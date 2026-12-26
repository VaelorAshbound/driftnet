### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T21:39:29Z
Owner, 2026-12-25: yes to client.ts as a third module entry point, and to changing that one sentence in CONSTRAINTS.md. The label floor-change-approved/DN-64 on the PR is still the owner's to add.

### 2026-12-26T04:34:03Z
phase: backlog -> build

### 2026-12-26T04:51:47Z
Review round 1: 3 required, all fixed test-first (routes and components may use client.ts; a change drops the module's kept answers also from a screen that keeps nothing; errorReporter and toReport are handed out). Also: foundation can't be named in apiOf, a client.ts may only hand out its own ui/, a type test for the names. Simplify: read again with code-simplification, nothing left to take out. Accessibility and web performance: no screen changed; the largest route grew 54 bytes before these fixes (limit 500).

### 2026-12-26T10:04:34Z
phase: build -> done

### 2026-12-26T10:04:34Z
Merged as #244 with the owner's label. Evidence: test/client-door.test.ts (a made-up module's typed calls, kept answers, foundation.rpc.completed and .failed, client.error.reported), test/boundaries.test.ts (each refused import), and in CI e2e 1-4, size and the full check. main's own run is green.
