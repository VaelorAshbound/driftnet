### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T09:25:19Z
From the DN-6 PR #25 review (deferred here): when the shell adds dynamic routes (e.g. /leads/$id), e2e/a11y.spec.ts SCREENS needs a sample URL per route pattern (the coverage guard lists patterns, page.goto needs a real path). Also consider one shared screen list for a11y.spec.ts and csp.spec.ts.

### 2026-12-15T11:47:49Z
Added from DN-12 (owner, 2026-12-15): web-perf and a11y audits before the shell's first deploy, plus one manual screen-reader pass on the phone. The bar's page stack (useSubPage, claim levels, focus only when a new page is on top and after first touch) is worked out in the prototype on feat/dn-12-screen-prototypes; reuse its rules and its unit tests.

### 2026-12-22T12:59:25Z
From DN-13 (2026-12-22): (1) the toast must clear the tab bar: checked here, as DN-13 has no tab bar. (2) The owner tried TalkBack and won't use it, so the 'one manual screen-reader pass on the phone' criterion needs their decision when this item is planned: another way to run it, or drop it knowingly. (3) Run the web-perf and a11y audits here, on the real shell.

### 2026-12-22T13:00:20Z
phase: backlog -> define

### 2026-12-22T13:04:28Z
Plan written: tasks/foundation/dn-14-plan.md (9 tasks, 6 PRs). Waiting for the owner's approval, and two answers: Orca on the laptop instead of TalkBack, and exception W4 (assertions on the placeholder 404 and error pages).

### 2026-12-22T13:06:04Z
Owner, 2026-12-22: leave the screen-reader pass out. Criterion dropped from the item and the plan (T8); axe and the Playwright checks of names, landmarks, focus and keyboard stay. Still open: approval of the plan and exception W4.

### 2026-12-22T13:09:27Z
Owner, 2026-12-22: 'Go' (plan and exception W4 approved). Corrects the entry above: the screen-reader criterion is NOT dropped. The app must be screen-reader and TalkBack ready; only the owner's own testing is left out. New T8: the agent runs TalkBack in an Android emulator and Orca in a container (Guidepup) and reads their speech logs. Not tried yet; a short run follows T1.

### 2026-12-22T13:09:27Z
phase: define -> build

### 2026-12-22T13:11:10Z
Owner, 2026-12-22: don't waste much time on the screen reader. T8 is one run of 30 minutes at most: TalkBack in an emulator, or Orca if it isn't talking after 15 minutes.

### 2026-12-22T13:12:21Z
T0: exception W4 committed on its own (187760c on docs/dn-14-plan). The owner approved W4 ('Go') and, away from the laptop, asked the agent to run the FLOOR_CHANGE_APPROVED=DN-14 command itself: used once, for that one line. PR opened. T1 is stacked on 21851b4, without W4.
