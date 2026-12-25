### 2026-12-24T23:18:45Z
Created.

### 2026-12-25T13:23:39Z
Done. With something typed (settings sections, the spending cap, codes not saved yet) a signed-out page stays, and a message links to the sign-in page in a new tab; back in, it goes away by itself. Nothing typed: the sign-in page, as before. Left out on purpose: password, email and passkey-name forms, where nothing of value is lost. e2e/settings.spec.ts passes with axe; check:task 3218 passed.

### 2026-12-25T13:50:50Z
Second review: the message could stay up to five minutes after signing in again when another part of the page had found out first (Costs, Devices). Now any return asks while it shows; and a message whose file didn't come is tried again.

### 2026-12-25T14:49:37Z
phase: backlog -> done

### 2026-12-25T14:49:37Z
Merged 2026-12-25, all checks green on the pull request and on main. Not live yet: waits for the next deploy.
