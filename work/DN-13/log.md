### 2026-12-12T12:45:58Z
Created.

### 2026-12-14T18:05:09Z
Looked at Vercel's UI SDK (ui-sdk.dev, vercel-labs/ui, released 2026-11-12, 0.1.0-beta.1, Apache 2.0): a library of 50+ UI behaviours (focus, typeahead, popups, drag) below Base UI's level, ready components for React/Vue/Svelte/Solid/Web Components, and an agent bridge (createAgent, WebMCP). The shadcn CLI already lists 'ui-sdk' as a --base option, but shadcn's docs and changelog don't document it yet. Recommendation (pending the owner's call): stay on Base UI for DN-13 (stable, shadcn's default and documented base, already in the prototype); revisit UI SDK at 1.0 or once shadcn documents the base. A base switch keeps shadcn's component API and our tokens.

### 2026-12-14T18:06:54Z
Owner agreed (2026-12-14): stay on Base UI for the kit; revisit UI SDK at 1.0 or once shadcn documents its ui-sdk base.

### 2026-12-14T18:25:31Z
Audit findings for the kit (2026-12-14, 6 audits on the DN-11 branch): (1) sheet focus escapes to aria-hidden page buttons (needs inert / Base UI drawer setup; e2e Tab-cycle test); (2) top row scroll link writes style.translate per scroll event, 17-26 ms paint: move to CSS scroll-driven animation or class toggle; (3) row fold animates height+padding: CLS 0.17, 70 ms paint: use a transform collapse; (4) WebGL wallpaper: 124-193 ms shader compile on main thread, 3.1 MP canvas, preserveDrawingBuffer ~12.5 MB: KHR_parallel_shader_compile, render <=1.5x, or bake to an image; (5) font: preload + metric-matched fallback; (6) forced colors: keep focus as outline, outline-hidden not outline-none, transparent borders, SelectedItem for selected; (7) scroll-padding-block for the fixed bars; tab bar must reflow at 200% zoom (no fixed px clip-path lens: use Base UI Tabs indicator vars); (8) do not port hand-rolled toast stacking, drawer, badge, empty, skeleton, switch: install shadcn's and restyle; (9) aria-busy loading output never announces arrival; (10) e2e/prototype.spec.ts bans 'Hanken Grotesk' in built files: narrow to prototype-only markers before the kit ships the font; (11) re-measure INP/LCP on a production perf page; glass cost on the phone's tiled GPU with ?fps=1 at 120 Hz and battery saver.

### 2026-12-14T19:17:04Z
Supersedes the 'outline-hidden' item in the audit findings above: keep nova's outline-none; the focus outline is a real outline (outline-solid outline-2 outline-offset-2 outline-ring) plus ring-2 ring-ring-offset band, on every focus variant. Full rules: docs/design/tokens.md, States (after the PR #40 second review).

### 2026-12-15T11:54:56Z
phase: backlog -> define

### 2026-12-15T11:54:56Z
Started 2026-12-15Z on branch feat/dn-13-design-kit (from chore/dn-12-close, which carries the DN-12 close commit). Skills: using-agent-skills -> planning-and-task-breakdown (plan), then incremental-implementation + test-driven-development, frontend-ui-engineering, shadcn, source-driven-development (Context7 for Tailwind v4, Vitest browser, Base UI). Plan written: tasks/foundation/dn-13-plan.md (10 tasks, 4 PRs, ~20 h, 3 owner checkpoints). Waiting for the owner's approval and two answers: low-power trigger (proposal: 'Solid surfaces' device switch, auto on prefers-reduced-transparency) and wallpaper (proposal: keep WebGL with audit fixes, still-image fallback).

### 2026-12-15T11:57:04Z
Owner 2026-12-15: low-power trigger = only a 'Solid surfaces' switch (no auto); reduced-transparency and more-contrast still make glass solid (accessibility, per tokens.md). Wallpaper = still image ('the one we saw in the prototype wasn't moving'), no WebGL; spec/tokens wording updated in T5. Plan approval pending: owner asked to have the plan read out.

### 2026-12-15T12:19:38Z
phase: define -> build

### 2026-12-15T12:19:38Z
Owner approved the plan 2026-12-15 ('Approved' + build, frontend-ui-engineering, apple-design, animation-vocabulary, emil-design-eng, find-animation-opportunities). T1 done: src/styles/app.css (Tailwind 4.3.5 via @tailwindcss/vite; every tokens.md colour as light-dark(), .dark only for --lens-sheen; @theme clears Tailwind's palette, type, weights, shadows, radii, curves; 8 type roles in rem; Hanken Grotesk from @fontsource-variable/hanken-grotesk 5.3.1, latin file preloaded; size-matched fallbacks measured with fontTools: Arial/Liberation Sans size-adjust 100.67% ascent 99.33% descent 30.1%, Roboto 101.35%/98.66%/29.9%). base.css removed (safe-area body margins moved into app.css). THEME_COLOR now #ebe3f3/#07070b (manifest too); icons keep their own #0b1020 ink, unchanged. Found and fixed: the build inlined the 1.6 KB cyrillic-ext font as data: (CSP font-src 'self' blocks it): vite build.assetsInlineLimit 0 + e2e/built-worker.spec.ts test (RED then GREEN). Tailwind base zeroes h1 margins: the placeholder h1 gets mt-6 so e2e/safe-area's merge test stays unchanged (floor-guard refused an edited assertion; reverted). Verification: tokens.test.ts 61 tests (mutation check: wrong brand, meta tracking, radius-xl each fail); pnpm check:task pass (876 tests, coverage 100%, floor-guard clean); vp build ok; size-limit / 112 kB of 160; pnpm test:e2e 114/114; pnpm lighthouse exit 0 (perf/a11y/bp 100, seo 54 noindex). Next: T2 theme switch, after the owner says go.
