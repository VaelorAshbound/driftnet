### 2026-12-26T09:23:15Z
phase: backlog -> build

### 2026-12-26T09:23:15Z
Fixed with tests: 6 (rare spellings, also two steps at once; not the company page and account of one name at LinkedIn: they can be two), 7 (t.me/s, patreon with a language and /c/, open.substack are remembered as the page they are), 8 (U+1D159, U+13441, U+13442, U+FFFC). Known limits in SPEC-leads: 2 (a hint for the old address would ask false questions), 3, 5 (one guarded function deletes there; a trigger would also stop the owner's own undo) and LinkedIn. Open, for the owner, since they change the contract: 1 and 4. Seven new API tests fail with the old code. Accessibility and web performance: no screen changes, nothing in the browser but one longer pattern.

### 2026-12-26T09:32:15Z
Review 1: changes asked for in the limits only. Corrected (a source can bring a nameless link back too; every guessed link, not only Patreon's). Also taken: rules one after another, more of YouTube's own names, open.substack.com is remembered as the site (its @ page can be a co-writer's), tests for 7 small breakages. Correction of the first log line: a trigger wouldn't stop the owner's undo; it is left out because one guarded function deletes there. The older lockout by /users/ is DN-95.

### 2026-12-26T09:38:56Z
Review 2: one regression of round 1's fix: an account whose link is open.substack.com/pub/x wasn't found any more. Fixed, red first, with an API test. Also: only a real newsletter name is taken (x.harbour, x@harbour are none), the limits about sites for phones and an account's own site corrected, more of YouTube's own names tested.

### 2026-12-26T10:06:21Z
Owner, 2026-12-26: yes to finding 1: after deleting on request, Driftnet names the other leads with the same address or account, and the owner decides about each. An addition to the contract. Finding 4 isn't decided yet.

### 2026-12-26T10:09:53Z
Finding 1 built as a question of its own before deleting, lead.alsoTheirs, not as an answer of lead.erase: once the lead is gone nobody can say what it shared, so an answer lost on the way would be lost for good; and no answer that exists changes. It looks for the keys that a request remembers (theirKeys, shared with erase.ts), with their other spellings. Instrumentation: timed as leads.also-theirs, and foundation.rpc.completed or .failed like every procedure. Measured on 80,000 keys in PGlite: lead_keys_value is used (bitmap), 1.4 ms. The screen waits for the prototype; state added to the brief of run 6. No screen changes: no accessibility or web performance audit.
