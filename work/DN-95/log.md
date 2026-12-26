### 2026-12-26T09:32:15Z
Created.

### 2026-12-26T09:44:18Z
phase: backlog -> build

### 2026-12-26T09:44:18Z
siteKey reads /users/<name>, /user/<name> and /u/<name> on a site that isn't on our list as that member's page, the same as /@<name>; not a shop's own pages there (login, register, password ...). It changes what siteKey says for links that had an answer: allowed only because leads was never deployed, so no hash and no key exists in production. Simplified the first pattern to a list. 10 tests red first. No screens: no accessibility or web performance audit.

### 2026-12-26T09:50:37Z
Review 1: changes asked for. Taken, 16 tests red first: the name behind a folder (/user/show/one), .php pages, one digit after /u/, mail services and placeholders first, any letters and one@other.example as a name, more of a site's own pages. The limit (a member's page we can't read counts as the site) is in SPEC-leads, ADR 0014 updated. Seven small breakages noticed.

### 2026-12-26T09:56:17Z
Review 2: some links still gave all members one page (/user/view/id/1, /user/profile.aspx). Fixed, 9 tests red first: every word before the name is skipped, more kinds of files, the @ comes off first. The rule for /users/ in spellings.ts was a second copy of siteKey's and is gone; github.com/users/<name> goes through IN_FRONT. An unknown word there is a limit in SPEC-leads.

### 2026-12-26T10:00:22Z
phase: build -> done

### 2026-12-26T10:00:22Z
Review 3: approved. check:task 0, 4,339 tests, 16/16 changed lines. Lost on purpose: /u/ and /user/ on listed platforms, which no real link uses.
