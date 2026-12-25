### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:51:24Z
Owner creates the OpenRouter key with a hard credit limit before this task.

### 2026-12-12T12:54:24Z
Owner already has an OpenRouter key; owner sets it as a Void secret in a normal terminal at this task.

### 2026-12-25T01:58:34Z
phase: backlog -> build

### 2026-12-25T02:23:31Z
Built and reviewed (two rounds, APPROVE; every finding fixed). Evidence: check:task 2,988 tests, changed lines 99.4%; test:db spend 3/3 on Neon (20 calls at once with one cent left: one goes out); the AI SDK and OpenRouter provider run in workerd with a made-up answer (cost read, a 402 is free). No real model was asked and no key used. No screen, so no a11y or webperf check. ADR 0012. First version held the lock for five trips to the database and timed out with 20 callers: now one database function.
