### 2026-12-12T12:45:58Z
Created.

### 2026-12-24T21:46:55Z
phase: backlog -> build

### 2026-12-24T22:23:37Z
Built: the list of sections and a page per section. TanStack Form is used headless: one FormApi per page in our own store (section-page.ts) and useField({ form, name }) in the components, not createFormHook: saving, conflicts and the focus are tested without a browser, and one field component is enough for all six sections. Offers start empty and are typed by the owner: the plan's 'seeded with the owner's prices' would publish them in this repository. Field specs stay out of every page's download (section-titles.ts): /more/devices is at 159.9 of 160 kB, so the next thing on every page needs room made first.

### 2026-12-24T22:23:37Z
Two tests of the Jobs pages (DN-21) ran axe without looking at what it found: now they do, and it finds nothing.
