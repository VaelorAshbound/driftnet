### 2026-12-12T12:44:07Z
Created.

### 2026-12-12T12:46:30Z
phase: backlog -> plan

### 2026-12-12T12:46:30Z
Plan drafted: tasks/foundation/plan.md, 24 tasks DN-4..DN-27 (7 S, 17 M), 3 checkpoints, design + platform tracks in parallel, est. 2-3 weeks. Waiting for owner approval + account setup answers.

### 2026-12-12T12:54:24Z
phase: plan -> build

### 2026-12-12T12:54:24Z
Plan approved by owner 2026-12-12. Repo public; sensitive docs local in private/.

### 2026-12-12T12:57:56Z
Owner revision before approval: phase 0 reordered to scaffold → checkpoint 0 (context + CONSTRAINTS.md, new DN-29) → CI enforcing constraints on every PR (DN-8, Neon DB job moved to DN-5) → observability (DN-20 expanded: logger, request IDs, tracing, client errors) → DB → deploy. Boundary test moved from DN-15 to dependency-cruiser (DN-29). Instrumentation criterion added to 14 production feature tasks. Spec §7 and C0 updated additively.

### 2026-12-12T13:05:57Z
Owner approved the revised plan 2026-12-12 ("approved /agent-skills:build"); building from DN-4.

### 2026-12-24T17:26:33Z
Owner's decisions for the night of 2026-12-24: merge without them when every check is green, a separate reviewer approved and its findings are fixed; deploy waits for the morning; go on past Checkpoint B (DN-39, DN-19, DN-21, DN-22); one sign-in lasts 30 days at most, however often it is renewed.
