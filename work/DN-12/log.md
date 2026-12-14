### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:51:24Z
Owner runs /prototype (owner-only emil design skill). At this task: stop, hand the owner the exact brief, wait for the prototypes.

### 2026-12-12T12:51:24Z
AI-slop detector: Impeccable, https://impeccable.style/docs/detector/ — read its docs before use.

### 2026-12-14T18:25:31Z
Audit findings for screen prototypes (2026-12-14): focus lands on <body> after Send (move to next draft's Send or the group heading); Undo window is 5 s and pauses only on hover/focus (WCAG 2.2.1: keep 'Sending… Undo' in the row for the whole delay or make it longer); three buttons all named 'Send' (aria-describedby to each draft's heading); sheet title should be 'Edit draft to …'; desktop layout needed (at 1280 the phone column floats, tab bar covers content): rail + breakpoints; lead/month rows duplicated in content.tsx; rename prototype variables to the tokens.md names first if building on the branch (--accent means brand there, lens in shadcn).

### 2026-12-14T19:37:51Z
Prep done on feat/dn-12-screen-prototypes (from feat/dn-11-design-prototype): (1) data.ts dead code removed (LEAD_DRAFT, ELSEWHERE, SCREEN_EMPTY, splitCents, firstName, useToday, useLeaving and their types; 380 -> 156 lines; nothing imported them). (2) stage.css variables renamed to tokens.md names (205 renames, whole-name match): ink->foreground, ink-2->muted-foreground, frost->glass, frost-solid->glass-solid, line->input, shade->shadow-color, accent->brand, accent-fill->primary, on-accent->primary-foreground, ring-back->ring-offset, press->ease-out, move->ease-drawer, blur/sat/sheen/edge->glass-*, lift->shadow-lift, warn->destructive, on-warn->destructive-foreground, tint->secondary, r-block->radius-xl, r-btn/r-bar/r-tab->radius-full, type vars->text-* (display, title, heading, body, label, meta, badge), f-text->font-sans. Kept (ours, not in tokens): wall, rim, field, pad-block, safe-*, gap/peek/toast/drawer locals. Verified: computed styles of every element in 6 states x 2 themes identical before/after except opacity (skeleton pulse and stagger caught mid-animation); vp check clean; e2e/prototype.spec.ts 6/6. Note: this branch adds @base-ui/react, so run pnpm install after switching to or from it. wi logs for DN-12 are written on this branch and copied to docs/dn-12-screens at PR time.

### 2026-12-14T19:38:52Z
Run 1 brief written: docs/design/briefs/dn-12-run-1-shell.md (shell: wide-screen navigation variants Rail / Sidebar / Dock; Today reused; empty states for Leads, Approve, Inbox, Deals; More hub; offline; error with request id; loading; not found; rules from tokens 1.1, spec, audits; dev-only guard + PROTOTYPE_MARKERS; verification incl. axe, pixel test, pinned Impeccable detector). Owner runs: /prototype Read docs/design/briefs/dn-12-run-1-shell.md and build it. Dev server running on 3500. Gotcha added: pnpm install after switching to a branch with other dependencies.
