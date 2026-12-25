### 2026-12-12T12:45:58Z
Created.

### 2026-12-25T02:47:02Z
phase: backlog -> build

### 2026-12-25T02:58:29Z
Decided: total spend (all services) counts against the cap, as spend_reserve does; the notification at 80% is a job started by the hourly look, deduped per month; no 'cap then' for past months (not kept); 'what it bought' comes with the audit and outreach modules.

### 2026-12-25T03:15:21Z
Review round 1: REQUEST CHANGES, 5 required (notification lost after a skipped run; menu and numbers can disagree; 'paused' said too late; dead calls shown as on their way; error after Enter not read), 5 optional, 3 nits. Fixing all but the rounding of rows.

### 2026-12-25T03:27:41Z
Review round 2: 3 required, all from the fixes (sql.raw, an hourly failed run after a notice cut off halfway, a promise that past months can't keep), fixed with tests seen red. Left: near on the 1st of a 31-day month can be told again on the 31st, as claims are kept 30 days (SPEC C0, fixed by a test on main); harmless and rare.

### 2026-12-25T03:28:45Z
Review round 3: APPROVE. Split into 4 stacked branches, feat/dn-25-1-summary to -4-screen.

### 2026-12-25T03:44:18Z
All 4 parts check:task 0; PRs opened onto #181. They wait with the stack for the owner's word on the PR-size rule (#169, #178: Drizzle's snapshot).

### 2026-12-25T10:12:37Z
Live since 2026-12-25 (aef3da7). Evidence: e2e costs (two devices, neither saved over unseen), browser tests (axe in both themes, a load that fails is said and reported), 19 checks green on the pull requests; the owner looked at it on the phone: good.

### 2026-12-25T10:12:37Z
phase: build -> done
