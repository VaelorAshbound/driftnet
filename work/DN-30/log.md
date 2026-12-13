### 2026-12-12T19:25:27Z
Created.

### 2026-12-13T06:49:43Z
From DN-6 audit: set statement_timeout on the role (ALTER ROLE app SET statement_timeout = ...), not per session: a session SET does not survive Hyperdrive pooling. Also revoke EXECUTE from PUBLIC on pg_sleep and its variants. Must land before the first route that runs a query for an anonymous user (incl. Better Auth sign-in).
