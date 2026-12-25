### 2026-12-22T09:39:24Z
Created.

### 2026-12-25T13:27:16Z
The sheet closed with the toast on main too; now Escape stops at the toast (toast.tsx). A dialog was already safe: its test passed before the fix and keeps it so, the sheet's failed first. In the built app (React on the document) Escape in the update offer isn't heard on the document: e2e/update.spec.ts.
