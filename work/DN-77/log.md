### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:10:36Z
From DN-66's review: whoever writes an identity key must lock the lead first, and ask what it has in a statement after the lock (READ COMMITTED: a subquery beside the lock reads from before the wait). Otherwise two at once give one lead two identities.

### 2026-12-25T23:10:36Z
From DN-66's review: after waiting for a lock, findLead has the lead id from before the wait. It must check then whether that lead was joined into another.
