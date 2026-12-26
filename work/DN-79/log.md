### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:47:43Z
Added has no deleted-on-request yet, and lead.add doesn't look at tombstones: add both here (contract.ts, record/add.ts).

### 2026-12-26T00:16:21Z
lead.update doesn't look at tombstones yet: add deleted-on-request to Updated, and remove the tombstone of a site the owner gives (record/update.ts).

### 2026-12-26T02:35:13Z
Built in two parts: the key and what it hashes (feat/dn-79-key), then deleting (feat/dn-79-erase). After the review of DN-77: deleting locks the joined leads older first, and an entry sent again answers with the lead that stayed. test/db on the dev branch: leads-erase 6/6, leads-add 2/2, leads-update 2/2. 14 unit mutants and 4 lock mutants caught.
