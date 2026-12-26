### 2026-12-26T09:23:15Z
phase: backlog -> build

### 2026-12-26T09:23:15Z
Fixed with tests: 6 (rare spellings, also two steps at once; not the company page and account of one name at LinkedIn: they can be two), 7 (t.me/s, patreon with a language and /c/, open.substack are remembered as the page they are), 8 (U+1D159, U+13441, U+13442, U+FFFC). Known limits in SPEC-leads: 2 (a hint for the old address would ask false questions), 3, 5 (one guarded function deletes there; a trigger would also stop the owner's own undo) and LinkedIn. Open, for the owner, since they change the contract: 1 and 4. Seven new API tests fail with the old code. Accessibility and web performance: no screen changes, nothing in the browser but one longer pattern.

### 2026-12-26T09:32:15Z
Review 1: changes asked for in the limits only. Corrected (a source can bring a nameless link back too; every guessed link, not only Patreon's). Also taken: rules one after another, more of YouTube's own names, open.substack.com is remembered as the site (its @ page can be a co-writer's), tests for 7 small breakages. Correction of the first log line: a trigger wouldn't stop the owner's undo; it is left out because one guarded function deletes there. The older lockout by /users/ is DN-95.
