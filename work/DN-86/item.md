---
id: DN-86
title: A swipe right after a tap is sometimes not seen in CI
phase: backlog
priority: medium
origin: DN-71
created: 2026-12-26T00:37:27Z
updated: 2026-12-26T00:37:27Z
---

## Description
`e2e/swipe.spec.ts`, "a tap still opens at once; so does a swipe with reduced motion", failed once in CI
(run 51871127970, #226, a change of the server only): after the swipe the page was still `/deals`, not
`/inbox`. The same test passed on that branch 40 minutes before. The swipe starts right after the address
has changed, perhaps before the new page listens. Find out which it is: the test is too early, or a real
finger can be too early as well, and then the swipe has a fault.

## Acceptance criteria
- [ ] The cause is named, shown with a slowed-down browser
- [ ] The test (or the swipe) is fixed without a longer waiting time
- [ ] 50 runs in a row on a slowed-down browser pass

## Verification
- [ ] playwright test e2e/swipe.spec.ts --repeat-each=50 -g "a tap still opens at once"

## Dependencies
None

## Files likely touched
- `e2e/swipe.spec.ts`
- `src/modules/foundation/ui/shell/`
