### 2026-12-26T09:32:15Z
Created.

### 2026-12-26T09:48:24Z
phase: backlog -> build

### 2026-12-26T09:48:24Z
client.on instead of once: the promise keeps the first error (25P04, still asserted), a later one on this same connection is heard and changes nothing. Every other connection still fails the run. Shown with a small emitter: once throws the second, on doesn't. leads-changes on Neon 2/2. The CI case itself came once and can't be forced.

### 2026-12-26T10:01:49Z
phase: build -> done

### 2026-12-26T10:01:49Z
Review: approved. Taken: the code 25P04 is checked again after the transaction, since inside it the failed rollback hid a wrong code. leads-changes on Neon 2/2 with it.
