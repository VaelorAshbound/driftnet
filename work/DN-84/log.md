### 2026-12-25T23:40:41Z
Created.

### 2026-12-26T04:40:57Z
phase: backlog -> build

### 2026-12-26T04:44:13Z
Built: .semgrepignore of our own, quality-gate.ts semgrep <report> <folder>… (a folder that gave no file is an unusable scan), mount() in test/browser/harness.ts reads its markup with DOMParser instead of innerHTML. Semgrep now reads 526 / 73 / 63 files of src / scripts / test, all tracked code files, 13 findings, 0 blocking. Browser tests that use mount(): 187 passed.

### 2026-12-26T04:44:13Z
phase: build -> review

### 2026-12-26T05:12:33Z
Review round 1: approved, 4 optional, all taken. The gate compares what Semgrep read with every code file git knows (712), so an ignore rule, a second .semgrepignore or a file over 1 MB can't hide one any more; the scan covers the whole repository, crons/, queues/, env.ts and e2e/ too (one innerHTML in e2e/swipe.spec.ts replaced); DOMParser is blocked in src/. Tried with planted files: all six refused. Simplify: read with code-simplification, nothing to take out. Accessibility and web performance: no screen involved.

### 2026-12-26T05:35:29Z
Round 2: approved. Its two optional findings and two nits are taken: .mts, .cts and upper-case endings are on the list (Semgrep doesn't read .mts, so one is refused by name), a name like é.ts isn't, git ls-files failing stops the script, and srcdoc, writeln, parseHTMLUnsafe and dangerouslySetInnerHTML outside a tag are blocked. Tried with eight planted files in a copy.

### 2026-12-26T07:14:18Z
phase: review -> done

### 2026-12-26T07:14:18Z
Merged with #245. Left for later: the object pattern also hits a destructured dangerouslySetInnerHTML, and { srcDoc: x }, setAttribute('srcdoc'), el['innerHTML'] and window.document.write still pass.
