### 2026-12-14T06:37:32Z
Created.

### 2026-12-25T13:31:33Z
pnpm emergency-check (scripts/emergency-check.ts), 15 s: emergency build ok, normal build ok, and dist/ holds the normal one after. Mutants: without the define, and without the emergency option, it exits 1 and names / and /sign-in. ADR 0002 step 1 says to run it first.

### 2026-12-25T13:52:04Z
Reviewed: stopped halfway it left the emergency build in dist/ and a server running. Now a stop ends the server and still makes the normal build (tried with SIGINT), and a page that answers an error is a problem. Not a separate output, as the item said: Void writes to two fixed folders, so the normal build goes last instead.

### 2026-12-25T14:49:37Z
phase: backlog -> done

### 2026-12-25T14:49:37Z
Merged 2026-12-25, all checks green on the pull request and on main. Not live yet: waits for the next deploy.
