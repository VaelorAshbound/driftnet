### 2026-12-22T19:15:05Z
Created.

### 2026-12-22T19:22:30Z
CI split: checks, browser (2 halves), e2e (2 halves) and lighthouse run side by side; 'constraints' keeps its name (the ruleset on main asks for it) and passes only when all of them succeeded. A run took 2 min 41 s (7.5 to 9 before). Same tests as before: 22 browser files, 145 + 144 = 289 e2e. Proven with a deliberately failing test: constraints failed and GitHub showed the merge as BLOCKED; reverted. No limit changed, no check removed.
