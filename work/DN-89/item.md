---
id: DN-89
title: Make room in the 160 kB for the screens of Leads
phase: backlog
priority: high
origin: DN-69
created: 2026-12-26T05:40:22Z
updated: 2026-12-26T05:40:22Z
---

## Description

The budget is 160 kB of JavaScript for each page, gzip. On `main` (2026-12-26) the largest are Devices 159.05, Costs 158.91 and Notifications 158.92 kB, and the empty Leads page is 153.14. The screens of Leads (DN-69 to DN-78) have to fit in about 7 kB, or something has to go.

Every page loads one file of 138.7 kB. What it is made of: react-dom 60, router-core 19, seroval 9, react-router 6, cn with its tables 8, foundation's own ui 4, react 3, start-client-core 3, Base UI 3, icons 1.5; the rest is below 2 each. About 100 kB of it is React, the router and what it needs (seroval).

## Acceptance criteria

- [ ] What only an error, a missing page or a lost connection shows isn't in the file that every page loads, and still shows without a connection
- [ ] It is known for each of the large parts (seroval, cn, the router) whether it can be smaller, with a measurement, and what it would cost
- [ ] Every page has at least 10 kB left, or the owner has the numbers to decide with; the 160 kB stay

## Verification

- [ ] vp build && size-limit
- [ ] pnpm test:e2e offline error
- [ ] pnpm lighthouse
