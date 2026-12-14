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
