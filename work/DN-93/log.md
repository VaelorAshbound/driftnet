### 2026-12-26T07:31:52Z
Cause: remove() said 'removed' first and told the device beside it, with code that loads only then (through the service worker). Proven in Chromium with a device that takes 700 ms: the old code fails with the error CI had, the new one passes. DN-89 isn't the cause; the four parts of DN-90 only changed what runs beside it. 'nothing drawn' stays unexplained: 49 runs without it, 24 of them on a CPU slowed eight times, the spot and the card drawn in each.

### 2026-12-26T07:38:56Z
Review: approved, four optional notes taken: our own memory is cleared before the wait, a check that could never run is out, the e2e device takes 300 ms (the old code still fails), a time limit in a test is out. check:task 0. Simplify: read, nothing more to take out. Accessibility: the dialog was busy before too, message and focus as before; web performance: nothing more is loaded.

### 2026-12-26T07:38:56Z
phase: build -> done

### 2026-12-26T08:18:20Z
phase: done -> build

### 2026-12-26T08:18:20Z
Merge stopped: e2e 2 failed once more in CI (run of 07:43), with the fix in. So there is a second cause. Not the browser: 240 of 240 made-up passkeys were forgotten with a reload at once, also on a slowed CPU. Not seen on the laptop. The test now records what the device was asked and answered, so CI can say which step is missing.

### 2026-12-26T08:46:21Z
Second cause, found by the reviewer: after adding, the page took the first passkey that was new in its list for its own. With another device adding one meanwhile (the browser tests share an owner) the name went to that one, and removing it later removed the other device's passkey. Now the device says which one it made. Proven in Chromium with a second device: the old code asks to forget an id the device doesn't have, the new one its own. Accessibility and web performance: nothing on the page changes.

### 2026-12-26T08:50:35Z
phase: build -> done

### 2026-12-26T08:50:35Z
Review 3: approved. check:task 0, 4,243 tests, 11/11 changed lines; browser tests of the three touched files 102 passed; passkey e2e 6 passed. Follow-ups, optional: 'Give it a name' without a field when the list doesn't come; a fixed e2e test with a second device.
