# DN-12 run 1 of 4: the shell around every screen

Brief for `/prototype`. Read with: `AGENTS.md`, `CONSTRAINTS.md`,
`docs/design/tokens.md` (version 1.1), `SPEC-foundation.md` sections 2 and 3,
`wi show DN-12` (the audit findings in its log).

## The one thing

The frame every Driftnet screen lives in, at every width: how you move between
screens, where the rest of the app lives ("More"), and what a screen looks like
when it has nothing yet, has lost the connection, or failed to load.

The look is decided (tokens 1.1, the DN-11 prototype). Variants differ in
**navigation layout and flow**, not in colour, type or glass.

## Variants: 3, each a different answer for wide screens

The phone layout (bottom tab bar, DN-11) stays in all three. They differ from
1024px up, where tokens.md says the tab bar becomes a rail:

| Name | Axis | Wide-screen idea |
|---|---|---|
| Rail | Compact | A narrow glass icon rail on the left (labels under icons), one content column, max 65ch for text. Closest to the phone. |
| Sidebar | Labelled | A wider glass sidebar with labels and live counts (drafts waiting, new replies), More's items listed under a divider. Content gets two columns where a screen has a list and a detail. |
| Dock | Floating | The phone's tab bar becomes a vertical floating glass pill, centred on the left edge; content stays a single centred column. Keeps the phone's feel on a laptop. |

If two of them end up too close while building, cut one and say so.

## Screens and states every variant shows

Use the picker per PICKER.md, plus these query params like `/prototypes/shell`:
`theme=light|dark|system`, `state=…`, `screen=…`.

1. **Today**: reuse the DN-11 content (approved), unchanged.
2. **Leads, Approve, Inbox, Deals**: their modules don't exist yet. Each gets a
   designed empty state that says what will appear there and when (example:
   Approve: "Drafts you approve go out from here. The engine writes the first
   ones after it finds leads."). One line, one sentence, an icon from the
   tab, no button unless there is a real action.
3. **More**: a hub for everything that is not a tab: Settings, Sessions and
   devices, Notifications, Jobs, Costs, and (later modules) Proof pages and
   Public audit, shown as "coming" without a dead link. Phone: a screen reached
   from the tab bar's More. Wide: per variant.
4. **Offline**: the last loaded data stays readable; a calm bar says "Offline.
   Showing what was loaded at 14:05." Every write control is disabled with the
   reason next to it ("Needs a connection"), never silently. Coming back online:
   the bar says so briefly and leaves.
5. **Error**: a screen that failed to load: what failed in plain words, a Retry
   button, and the request id in small type for support. Not a blank page.
6. **Loading**: the DN-11 skeleton for Today; the empty-state screens load
   instantly (nothing to fetch).
7. **Not found**: a wrong URL inside the app: says so, one way back to Today.

Every screen answers: where am I (heading + the chosen tab), where can I go, how
do I get out.

## Rules (from tokens 1.1, the spec and the audits)

- **Names**: use the token names already in `-shell/stage.css` (renamed in DN-12
  prep). New values only from tokens.md's scales.
- **Components**: shadcn first, then Base UI, then our own (tokens.md rule 1).
  Base UI is installed on this branch (`@base-ui/react`); use its parts for
  menus, dialogs and toasts, not hand-rolled ones.
- **Glass budget**: at most 6 glass surfaces at rest; parts inside glass are not
  glass. Text on glass only where the pixel test passes; no gradient behind text.
- **Accessibility**: landmarks (`nav` with a label, `main`), `aria-current` on the
  chosen tab, focus as the tokens.md outline + band, targets 44px (48 normal),
  keyboard order matches reading order, a skip link on wide screens. Disabled
  writes keep their reason visible and announced. Offline and back-online
  announced politely (`role="status"`).
- **Media queries**: `prefers-reduced-motion` (fades only),
  `prefers-reduced-transparency` (solid surfaces), `prefers-contrast: more`,
  `forced-colors`.
- **Widths**: 360, 400 (the phone, safe areas top 48 / bottom 20), 768, 1024,
  1280, 1440. Nothing floats in the middle of a wide screen with the tab bar
  over content (DN-12 audit).
- **Motion**: tokens.md durations and curves; switching screens is instant
  (tabs are used many times a day).
- **Data**: made up. No real people, companies or places; no real city names.
- **Dev only**: the new route throws `notFound` outside `import.meta.env.DEV`,
  like `src/routes/prototypes/shell.tsx`. Add its unique strings to
  `PROTOTYPE_MARKERS` in `e2e/prototype.spec.ts` and keep its assets inside a
  `-` folder under `src/routes/prototypes/`.
- **CSP**: no inline `<style>`; styles come from CSS files.

## Verify before showing me

1. `vp check` clean; `pnpm exec playwright test e2e/prototype.spec.ts` passes.
2. Console clean at every width and state, both themes.
3. axe (color-contrast and all rules): 0 violations, 0 incomplete, both themes,
   phone and 1280 wide.
4. The pixel test (scratchpad `tok/collect.mjs` + `ratios.py`) for any new text on
   glass: every pair at or above its floor.
5. The AI-slop detector, pinned: `npx impeccable@<version> detect --viewport
   400x869 <url>` and at 1280x800. Fix findings or say why one is intended.
6. Screenshots of each variant at 400 and 1280, both themes, sent to me.

## Hand back

- The picker URL and the keys to flip.
- The variant table: name, axis, when it is the right choice, its cost.
- A draft of this group's part of `docs/design/screens.md`: for each screen,
  its states and the contract procedure that will feed it (`session.current`
  for the signed-in shell; none for the empty tabs until their modules; the
  service worker cache for offline; C0 error codes for the error state).
