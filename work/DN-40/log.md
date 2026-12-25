### 2026-12-23T09:47:51Z
Created.

### 2026-12-23T15:24:54Z
DN-14 T9 audit, measured on More at 360x560: back from Costs the page scrolls to where it was, but focus goes to the screen's name, so the next Tab lands on Settings and jumps to the top. Same fix as this item: focus the row you came from.

### 2026-12-25T13:50:39Z
Done. Back puts the focus on the link to the page just left, by the router's place in the history; the scroll stays. No such link, or one that isn't shown: the screen's name, as before. Checked: focus.test.ts, e2e more 9, slide, shell 30, swipe 21, jobs, settings, error all pass. Owner approved the changed lines (W11).

### 2026-12-25T15:14:09Z
CI found a second older line, in the slide's test. The owner said yes to it as well (W12).

### 2026-12-25T15:14:09Z
phase: backlog -> done
