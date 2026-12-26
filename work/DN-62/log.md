### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T21:35:51Z
phase: backlog -> plan

### 2026-12-25T21:36:19Z
Plan drafted from the approved spec: 20 tasks (DN-63 to DN-82) in 4 phases, 3 checkpoints. One question to the owner: client.ts as a third module entry point (changes a sentence in CONSTRAINTS.md). Waits for approval; not committed.

### 2026-12-25T21:39:29Z
Owner approved only the third door (DN-64). The plan as a whole is NOT approved yet: no build.

### 2026-12-25T21:45:16Z
Plan checked against CONSTRAINTS.md and observability at the owner's request. Fixed in the draft: @ts-expect-error (floor forbids it) replaced by expectTypeOf, join/** added to mutation, /leads added to Lighthouse, a11y named for new routes, events for notes, edits, questions, refused moves and changes, two runbooks. Three spec changes wait for the owner's yes (search words not in the address). Plan still NOT approved.

### 2026-12-25T21:47:40Z
Instrumentation criterion added to DN-64, DN-73, DN-78, DN-81 (the other feature tasks had one). No task added. Plan still not approved.

### 2026-12-25T21:49:44Z
CI checked at the owner's request: check:full runs on every PR and constraints is required on main. Gap: the db job isn't required. DN-83 (L0) added, 21 tasks. Changing the ruleset needs the owner's yes. Plan still not approved.

### 2026-12-25T21:55:10Z
Owner's drill recorded word for word in the plan (For every task, 1). Plan still not approved.

### 2026-12-25T22:01:51Z
Plan approved by owner 2026-12-25, with the three spec changes and the GitHub ruleset change of DN-83. For this night only: push, PRs and merges allowed when all CI checks incl. db are green and the review is clean (max 3 rounds, else unmerged); no deploy, no production DB. Prototypes wait for the owner; build what is behind the screens first.

### 2026-12-25T22:01:51Z
phase: plan -> done

### 2026-12-26T04:24:56Z
2026-12-26, owner: "yes, keep merging today under the same rules": every CI check green (db included), the separate reviewer has nothing important left, no deploy, no production database, no label set by an agent.

### 2026-12-26T04:51:47Z
Drill check asked by the owner: simplify was done with its skill only for DN-63 (one more noted in DN-77), and DN-77 had a fourth short look before its merge although the limit is 3. A simplify pass over the merged leads code follows as its own PR; every drill step is logged per task from now on.
