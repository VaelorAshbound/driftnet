### 2026-12-12T12:45:58Z
Created.

### 2026-12-24T21:46:55Z
phase: backlog -> build

### 2026-12-24T22:23:37Z
Built: the list of sections and a page per section. TanStack Form is used headless: one FormApi per page in our own store (section-page.ts) and useField({ form, name }) in the components, not createFormHook: saving, conflicts and the focus are tested without a browser, and one field component is enough for all six sections. Offers start empty and are typed by the owner: the plan's 'seeded with the owner's prices' would publish them in this repository. Field specs stay out of every page's download (section-titles.ts): /more/devices is at 159.9 of 160 kB, so the next thing on every page needs room made first.

### 2026-12-24T22:23:37Z
Two tests of the Jobs pages (DN-21) ran axe without looking at what it found: now they do, and it finds nothing.

### 2026-12-24T23:04:22Z
Separate review: one critical, five required findings, all fixed test-first. Critical: Keep mine that then failed, followed by Discard, could undo the other device's save unseen; their values are now the baseline before yours go on top. Also: a save after the session ended keeps what you typed; the legal name's page loads the rest for its preview; the focus survives a failed save by Enter and a second failed load; late answers have tests. Optional ones fixed too: order changes always shown, invisible or half characters refused, the list never goes back to an older version, the legal name isn't read just to know it exists. Planted import of legal.ts from another module: the real dependency-cruiser refuses it (legal-name-is-for-pipeline).

### 2026-12-24T23:18:45Z
Second look at the fixes: APPROVE. Its four small extras are fixed with tests (the list's focus of the last visit, the legal page no longer waits for the other settings, Keep mine when nothing is left to save, half a character in an address). Left as its own item: coming back signed out with something typed. Sign-in and devices went over 160 kB; its cards now load in one go: 153.2 kB.

### 2026-12-25T01:34:28Z
Done. Merged as #160-#167. Evidence: two devices, CONFLICT, 'Keep mine' (e2e/settings.spec.ts, on the built Worker); 20 rivals on Neon, one wins (pnpm test:db settings 2/2); a stored legal name in no public answer (sentinel, e2e/settings.spec.ts); settings.updated and settings.conflict with expectLogged, never the values; a planted import of readLegalIdentity is refused (test/boundaries.test.ts).

### 2026-12-25T01:34:28Z
phase: build -> done
