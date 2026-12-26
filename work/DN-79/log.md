### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:47:43Z
Added has no deleted-on-request yet, and lead.add doesn't look at tombstones: add both here (contract.ts, record/add.ts).

### 2026-12-26T00:16:21Z
lead.update doesn't look at tombstones yet: add deleted-on-request to Updated, and remove the tombstone of a site the owner gives (record/update.ts).
