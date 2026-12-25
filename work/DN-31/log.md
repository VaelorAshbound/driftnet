### 2026-12-13T06:18:31Z
Created.

### 2026-12-25T13:57:58Z
Built, not merged. Pages send report-to and Reporting-Endpoints, and Trusted Types report-only; POST /api/csp-reports logs csp.violation.reported (path only, never the script's text), 10 a minute per client IP, 16 kB, 20 reports. Not on the no-content policy: an answer that isn't a page runs nothing, so it has nothing to report. The two addresses loaded by hand (sw.js, Turnstile) go through one Trusted Types policy (trusted-script-url.ts). Chromium reports only over https, and only the full one: e2e/support/https-front.ts puts a throwaway certificate before the app. Measured: no reports on any of the 22 screens. Turnstile's own script is left out of that test. Waits for the owner's yes to two changed lines in e2e/csp.spec.ts (the page policy now ends in report-to csp).

### 2026-12-25T14:00:56Z
Security review: nothing leaks; three things fixed. A page that breaks badly sends more than 16 kB (each report repeats the policy), so 128 kB and 100 reports fit now, at most 20 lines, repeats counted. Browsers cut an extension's address to one word, which the filter missed. Tests and the live check now look for the two new headers on every kind of page. A text that is no address and no plain word is not logged. After the deploy: look in the logs whether Turnstile's own script reports on the sign-in page, before the last box is ticked.

### 2026-12-25T15:16:14Z
phase: backlog -> review

### 2026-12-25T15:16:14Z
Owner said yes to the two changed lines (W13). All 32 browser spec files pass, on desktop and (where they run there) phone. Two boxes wait for the deploy: seen in Workers Observability by name, and no Trusted Types report from Turnstile's own script.

### 2026-12-25T17:12:48Z
Live 2026-12-25T17:10Z (Worker f6502848). On the live sign-in page, with the real Turnstile: no violation and no Trusted Types report by itself. One refused picture (example.com) on purpose: the browser blocked it, and csp.violation.reported showed in Workers Observability with its directive and address. The pages behind the sign-in: zero reports in the browser tests, not looked at live.

### 2026-12-25T17:12:48Z
phase: review -> done
