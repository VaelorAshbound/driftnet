---
id: DN-93
title: The device is told that a passkey is gone before the page says so
phase: build
priority: high
origin: DN-18
created: 2026-12-26T07:28:20Z
updated: 2026-12-26T08:18:20Z
---

## Description

`remove()` in `devices/passkeys-flow.ts` says "removed" at once and asks the device to forget the passkey beside it, with code that still has to load. Whoever closes or reloads the page then keeps a dead passkey in the phone's list. `e2e/passkey.spec.ts` failed on it twice on 2026-12-26 (runs 51913166566 on main and 51910814050), since the browser tests run in four parts.

Another test of that file failed once (run 51914365839, "nothing drawn"). 49 runs on the laptop, half of them on a slowed CPU, didn't show it. It says now which of the two wasn't drawn.

## Acceptance criteria

- [x] While the device is being told, the dialog stays busy; then the page says "removed" (tested)
- [x] A device that doesn't answer keeps nobody waiting for more than two seconds (tested)

- [x] A passkey that another device added meanwhile is never taken for the one made here (tested)
- [x] The browser test says what the device was asked and what it answered

## Verification

- [x] pnpm check:task
- [x] e2e/passkey.spec.ts, with a slow device
