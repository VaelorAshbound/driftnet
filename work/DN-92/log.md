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

### 2026-12-26T10:22:29Z
alsoTheirs, review round 1 (separate reviewer): request changes. It looked only at the other leads' keys, so a page that only an account links to, a link that names nobody, a guess and other spellings of an address weren't found, and it worked one way only. Now the database finds who could be one (a name as a whole word, a mailbox, the very same link, in keys, sightings and the website shown) and each is compared as a request's block would. Tests go both ways; a lead known by a name alone names nobody. Hand-made mutants: all noticed but the early return for a lead with nothing to look for, which changes no answer. Measured in PGlite, 20,000 leads, 60,000 keys, 40,000 sightings: about 0.5 s, also for a one-letter account (4.8 s before whole words). Worst cases: an account named like a word in every link 4.7 s, one person with 300 websites 13 s, which the app's limit of 10 s would stop: it fails, and the screen has a state for that. No index: rare, by hand.

### 2026-12-26T10:32:43Z
alsoTheirs, review round 2: request changes. Fixed, tests first (6 red): members of the asking lead's site were named and could push out who is really theirs (only pages count now, as with accounts); an account that ends in / was missed; a coded @ was missed; the spec's sentence claimed more than is true. Left, all rare: two leads with the same address of a service's front page that isn't / (facebook.com/login) name each other, and tumblr.com/blog/view/lark and instagram.com/stories/lark/1 are found one way only. The owner decides about each, so a wrong name costs a look. Cost limit in PGlite: about 150 websites of one person in 10 s, not 300.

### 2026-12-26T10:37:11Z
alsoTheirs, review round 3: approved, nothing left to fix. The reviewer compared all three versions on 389 made-up leads: nothing that should be found was lost, no strangers. Its two nits in SPEC-leads are fixed. github.com/orgs/lark is found one way only, like the two guesses above. check:task 0 on c8e1853: 4,406 tests, 79/79 changed lines. No accessibility or web performance audit: no screen changes. Still open in DN-92: finding 4, a question for the owner.

### 2026-12-26T11:30:14Z
1 is lead.alsoTheirs (#259). 4: the owner says leave it: a known limit in SPEC-leads. So each of the eight is fixed with a test or a known limit. check:task ran with #256, #257 and #259; the last change is words only.

### 2026-12-26T11:30:14Z
phase: build -> done
