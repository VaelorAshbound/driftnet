### 2026-12-25T05:50:48Z
Created.

### 2026-12-25T05:52:47Z
Fixed after the audit; findings 9 and the start of 7 are left, see the open boxes. Browser: 199 of 199 in the eight changed files. Text at 200% on 320px was really cut off (the cost table, the month, a device's button) and is measured now.

### 2026-12-25T06:00:42Z
Reviewed by a separate agent: changes requested, done. 'Blocked' goes once it is allowed again; Enter during a save can't end it; the offline error goes with the connection; 'Sending…' can't wipe another card's words; the reason is on Jobs' and the devices' buttons too; the switches fade only offline. Two tests that would have passed without the fix now wouldn't. Left: two devices with one name added on one day sound the same; the narrow cost table's second line is part of the row's name.

### 2026-12-25T06:24:48Z
Second review of the fixes: APPROVE. Correction: only the 'Sending…' timer can't go over another card's words; an action that ends still does, as before DN-55 (one message for the screen). New: Jobs and Devices are tested offline, each button gives its reason (46 of 46 in those two files).

### 2026-12-25T12:17:28Z
The toasts' region is 'Messages' (W9, owner's yes 12:1xZ). 'Loading …': the shell has one region from the first paint (loading-says.tsx); a status line that comes with its words has them said there after 400 ms, if it is still loading. Changes later are still read from the line itself, so nothing is said twice.

### 2026-12-25T13:03:53Z
Reviewed by a separate agent: approved. Fixed from it: with two loading lines on one screen (Devices) the first to finish silenced the other; two comments.

### 2026-12-25T14:49:37Z
phase: review -> done

### 2026-12-25T14:49:37Z
Merged 2026-12-25 (#203). Not live yet.
