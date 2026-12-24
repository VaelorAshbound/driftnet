---
id: DN-30
title: "F2b: Role hardening: revoke default function EXECUTE, app statement_timeout and connection limit"
phase: build
priority: medium
origin: DN-5
created: 2026-12-12T19:25:27Z
updated: 2026-12-24T05:47:49Z
---

Deferred from DN-5 (PR 2 review). Role-level SQL, run as the owner role.
A migration does it (since DN-16 there is a runner), so the dev branch, CI's branches and
production all get the same three commands:

- [x] Revoke default EXECUTE on functions from PUBLIC (ALTER DEFAULT PRIVILEGES FOR ROLE driftnet_owner REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC), so app runs only functions granted to it
- [x] app role: statement_timeout (e.g. 10 s) so a runaway query can't hold a connection
- [x] app role: CONNECTION LIMIT sized for Hyperdrive's pool
- [x] test:db asserts each setting as app

Owner shown the exact SQL before it runs.
