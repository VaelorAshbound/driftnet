### 2026-12-23T16:13:07Z
Created.

### 2026-12-23T16:19:34Z
phase: backlog -> build

### 2026-12-23T16:30:13Z
Built. On a phone a 48px glass button at the right end of More's bar, from 1024px the last row of the menu; both press the circle that pulling brings, so there is one way to refresh and one set of messages. Changed on the way: the button stays 48px with large text (More was cut into single letters at 320px and 200%), Refresh stands at the menu's end, apart from the places, and the menu scrolls below 49rem instead of 46 (it needs 714px). A screen reader finds two buttons called Refresh on More and beside the wide menu: both do the same, so the same name is right (WCAG 3.2.4). A second failed Refresh is a new toast (DN-44). JavaScript: at most 154.0 of 160 kB.

### 2026-12-23T16:56:15Z
phase: build -> done

### 2026-12-23T16:56:15Z
Merged as #100 and live (fifth deploy, main 1afb0f1, version 7a1fa089, 2026-12-23T16:53Z), together with DN-41's class tables (#101). Checks after it: live-check all passed (38 files), a11y:live 72 of 72, Lighthouse 100/100/100 three times, LCP 1.1 s, CLS 0. Back: void project rollback bfabade9.
