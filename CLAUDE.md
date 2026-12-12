@AGENTS.md

## Claude Code specifics

- `~/Projects/CLAUDE.md` (the owner's global rules and default stack) also applies.
- Skills: route stack work with `stack-router`, process with
  `agent-skills:using-agent-skills`. Current library docs come from Context7 before
  any new API is used.
- Track every task with `wi` (prefix `DN`); log decisions with `wi log`.
- Write scratch files to the session scratchpad, never into this repo or `/tmp` clones
  that outlive the task (see gotchas, "Reusing a clone").
