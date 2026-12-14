### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:51:24Z
Owner runs /prototype (owner-only emil design skill). At this task: stop, hand the owner the exact brief, wait for the prototypes.

### 2026-12-12T12:51:24Z
AI-slop detector: Impeccable, https://impeccable.style/docs/detector/ — read its docs before use.

### 2026-12-14T18:25:31Z
Audit findings for screen prototypes (2026-12-14): focus lands on <body> after Send (move to next draft's Send or the group heading); Undo window is 5 s and pauses only on hover/focus (WCAG 2.2.1: keep 'Sending… Undo' in the row for the whole delay or make it longer); three buttons all named 'Send' (aria-describedby to each draft's heading); sheet title should be 'Edit draft to …'; desktop layout needed (at 1280 the phone column floats, tab bar covers content): rail + breakpoints; lead/month rows duplicated in content.tsx; rename prototype variables to the tokens.md names first if building on the branch (--accent means brand there, lens in shadcn).

### 2026-12-14T19:32:24Z
phase: backlog -> define

### 2026-12-14T19:33:06Z
Started 2026-12-14. Skills: using-agent-skills, stack-router (shadcn, emil-design-eng, apple-design, web-design-guidelines), frontend-ui-engineering. Read: item, plan (Phase 1, F9), SPEC-foundation scope 1-6 and UI contracts C1-C5, tokens.md v1.1, DN-12 audit findings. Impeccable detector docs read (https://impeccable.style/docs/detector/): local CLI 'npx impeccable detect <url> --viewport 390x844', exit 0 clean / 2 findings / 1 scan error, no AI conversation; pin a version before use. Branches: docs/dn-12-screens (from main: screens.md + wi logs, the PR) and feat/dn-12-screen-prototypes (from feat/dn-11-design-prototype: prototype code, never merged, like DN-11).

### 2026-12-14T19:34:28Z
Owner decisions (2026-12-14): 4 /prototype runs: (1) shell: desktop rail, More hub, tab empty states, offline/error/loading; (2) sign-in; (3) settings, sessions, push preferences; (4) jobs and costs. Variants: 3, or 2 when only 2 directions really differ (look fixed by tokens 1.1; variants differ in layout and flow). Prep first: rename the prototype's CSS variables to tokens.md names and remove dead sample data on the prototype branch before run 1.
