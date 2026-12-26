### 2026-12-26T09:32:15Z
Created.

### 2026-12-26T09:44:18Z
phase: backlog -> build

### 2026-12-26T09:44:18Z
siteKey reads /users/<name>, /user/<name> and /u/<name> on a site that isn't on our list as that member's page, the same as /@<name>; not a shop's own pages there (login, register, password ...). It changes what siteKey says for links that had an answer: allowed only because leads was never deployed, so no hash and no key exists in production. Simplified the first pattern to a list. 10 tests red first. No screens: no accessibility or web performance audit.
