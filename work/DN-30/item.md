---
id: DN-30
title: "F2b: Role hardening: revoke default function EXECUTE, app statement_timeout and connection limit"
phase: backlog
priority: medium
origin: DN-5
created: 2026-12-12T19:25:27Z
updated: 2026-12-12T19:25:27Z
---

Deferred from DN-5 (PR 2 review). Role-level SQL, run as the owner role on main and dev (and the driftnet-ci project's main), in a small PR with a script and tests:

- [ ] Revoke default EXECUTE on functions from PUBLIC (ALTER DEFAULT PRIVILEGES FOR ROLE driftnet_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC), so app runs only functions granted to it
- [ ] app role: statement_timeout (e.g. 10 s) so a runaway query can't hold a connection
- [ ] app role: CONNECTION LIMIT sized for Hyperdrive's pool
- [ ] test:db asserts each setting as app

Owner shown the exact SQL before it runs.
