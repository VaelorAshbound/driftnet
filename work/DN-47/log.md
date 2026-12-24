### 2026-12-23T19:08:21Z
Created.

### 2026-12-24T05:20:32Z
phase: backlog -> build

### 2026-12-24T05:21:42Z
Owner approved exception W5 (assertion-removed, the tests of the live check and of the privacy list, expires 2026-12-31) in the chat, after seeing what changes and the exact command ("You do it"), so Claude ran the two commits with FLOOR_CHANGE_APPROVED=DN-47, this once. Checked first: both tests fail without the change; a made-up owner_email column fails the unit tests by name; the live app answers POST /__void/migrate with our own 404.

### 2026-12-24T05:36:00Z
Merged with the owner's yes: #107, squash cbea8a4. CI green on the PR (10/10, label floor-change-approved/DN-47) and on main. Not deployed. This line and the phase change go in with the next PR.

### 2026-12-24T05:36:00Z
phase: build -> done
