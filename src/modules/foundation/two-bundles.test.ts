import { expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { guardConsole } from "./console-guard.ts"

// Void bundles queues/ and crons/ on their own (ADR 0011): one Worker, one
// console, and two copies of our logger.
test("the guard knows the lines and errors of the Worker's other bundle", async () => {
  const logs = captureLogs()
  const undo = guardConsole()
  vi.resetModules()
  const other = await import("./log.ts")
  const error = new Error("no")
  other.log.info("job.run.started", { attempt: 1 })
  other.log.error("job.run.failed", { error })
  console.error("Scheduled jobs failed", error)
  undo()
  expect(logs.lines.map(({ event }) => event)).toEqual([
    "job.run.started",
    "job.run.failed",
  ])
})
