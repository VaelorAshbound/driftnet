### 2026-12-12T12:45:58Z
Created.

### 2026-12-14T18:05:09Z
Looked at Vercel's UI SDK (ui-sdk.dev, vercel-labs/ui, released 2026-11-12, 0.1.0-beta.1, Apache 2.0): a library of 50+ UI behaviours (focus, typeahead, popups, drag) below Base UI's level, ready components for React/Vue/Svelte/Solid/Web Components, and an agent bridge (createAgent, WebMCP). The shadcn CLI already lists 'ui-sdk' as a --base option, but shadcn's docs and changelog don't document it yet. Recommendation (pending the owner's call): stay on Base UI for DN-13 (stable, shadcn's default and documented base, already in the prototype); revisit UI SDK at 1.0 or once shadcn documents the base. A base switch keeps shadcn's component API and our tokens.

### 2026-12-14T18:06:54Z
Owner agreed (2026-12-14): stay on Base UI for the kit; revisit UI SDK at 1.0 or once shadcn documents its ui-sdk base.
