# ADR 0003: The sign-in code field and the switch are ours, not shadcn's

Status: accepted (DN-13 T6, 2026-12-15)

## Context

tokens.md rule 1: for each control, shadcn first, then Base UI, then ours.
The DN-13 plan lists shadcn's Input OTP for the two-factor code
(screens.md, sign-in: 6 digits, `one-time-code`) and a native
`<input type="checkbox" switch>` for the switch.

Pages carry a strict CSP: `style-src 'self'` plus a per-request nonce
(DN-6). A `style="…"` attribute in server-rendered HTML is blocked, so the
plan asks every component's test to render it on the server and find no
`style` attribute.

## Options for the code

1. **shadcn's Input OTP (the `input-otp` package, 1.5.0, MIT).** Six boxes
   over one transparent real input. It writes `style` attributes on its
   container and its real input in server HTML (read in its built
   `dist/index.mjs`), so under our CSP the real input loses its place until
   it re-renders, and the server test fails. It also adds a dependency and
   injects a `<style>` element at run time.
2. **One shadcn Input set up for codes.** Chosen. `autocomplete=
   "one-time-code"`, `inputmode="numeric"`, digits in the title type,
   spaced and centred. No dependency. A pasted code, a password manager and
   the phone's code autofill fill one field, and a screen reader reads one
   field with one label. The field keeps digits only and then the first 6,
   so "204 816" pastes whole: `maxlength` would cut it to "204 81" first,
   and `pattern` would reject the space. GOV.UK's "Confirm a phone number"
   pattern also uses one field and says to allow spaces, hyphens and dashes.

## Options for the switch

1. **shadcn's Switch (Base UI).** Its hidden input carries a `style`
   attribute in server HTML (seen by rendering it), so the same CSP problem.
2. **The native checkbox with `switch` and `role="switch"`.** Chosen, as
   the plan said. Safari 17.4+ knows `switch`; Chrome 159 does not and reads
   the element as a checkbox, so `role="switch"` names it a switch there
   (WAI-ARIA APG, "Switch using HTML checkbox input"). The look is ours
   (`appearance: none`): track, thumb in `::before`, a 44px tap area in
   `::after`.

## Consequences

- `src/components/ui/code-input.tsx` and `src/components/ui/switch.tsx`
  are ours; their browser tests hold them to the same checks as shadcn's
  (axe, the pixel test, 3:1 edges, focus, reduced motion).
- The box-per-digit look of Input OTP is not available. If the owner wants
  it, it has to be built without inline styles (a later decision).
- oxlint's `jsx-a11y/role-has-required-aria-props` flags `role="switch"`
  on the checkbox, asking for `aria-checked`. eslint-plugin-jsx-a11y
  exempts this case; ARIA in HTML says not to set `aria-checked` on a
  native checkbox. The owner chose (2026-12-15) to turn that one rule off
  for `src/components/ui/switch.tsx` only (`vite.config.ts`, lint
  overrides); every other file keeps it.

## Addendum: Progress (DN-13 T7, 2026-12-19)

shadcn's Progress is Base UI's. Rendered on the server it writes two
`style` attributes: the indicator's width and a visually hidden helper
span (its text would show if the style were blocked). Under the CSP the
bar would stay empty until its value changed. Base UI has no other
progress part to build on, so Progress is ours: the native `<progress>`,
whose `value` attribute draws the fill (no style, no script, read as a
progress bar), styled with `appearance: none` and its `-webkit-` and
`-moz-` pseudo-elements, and drawn by the browser again under forced
colours. Chrome does not name it from `<label for>`: name it with
`aria-labelledby` or `aria-label`. Only Chromium is tested here; Firefox's
`::-moz-progress-bar` is not.
