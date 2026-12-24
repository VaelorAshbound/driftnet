import { describe, expect, test } from "vite-plus/test"
import type { Id } from "#/lib/ids.ts"
import type { JobRun, JobsOverview } from "../../contract.ts"
import { byDay, duration, facts, nextUp, none, runLine } from "./words.ts"

// DN-21: what the Jobs pages say. Local times, as the owner reads them.
const NOW = new Date(2026, 11, 24, 14, 2).getTime()
const ago = (seconds: number) => new Date(NOW - seconds * 1000)
const run = (more: Partial<JobRun> = {}): JobRun => ({
  runId: "1" as Id<"JobRun">,
  jobId: "radar.look",
  title: "Look around",
  status: "done",
  attempt: 1,
  maxAttempts: 5,
  createdAt: ago(60),
  dueAt: ago(60),
  startedAt: null,
  endedAt: null,
  summary: null,
  errorCode: null,
  errorText: null,
  isDismissed: false,
  ...more,
})

test.each<[Partial<JobRun>, string]>([
  [{}, "Done"],
  [{ summary: "3 new places." }, "Done · 3 new places."],
  [{ status: "skipped", summary: "No key yet." }, "Skipped · No key yet."],
  [
    { status: "running", attempt: 2, startedAt: ago(42) },
    "Running · attempt 2 of 5 · started 42 s ago",
  ],
  [
    { status: "running", startedAt: ago(5 * 60) },
    "Running · attempt 1 of 5 · started 5 min ago",
  ],
  [{ status: "running" }, "Running · attempt 1 of 5 · started 1 s ago"],
  [
    { status: "queued", dueAt: ago(-300), errorText: "No answer" },
    "Tries again in 5 min: No answer",
  ],
  [{ status: "queued" }, "Tries again any moment"],
  [{ status: "queued", attempt: 0 }, "Queued · starts soon"],
  [
    { status: "queued", attempt: 0, dueAt: ago(-3 * 3600) },
    "Queued · starts in 3 h",
  ],
  [
    { status: "queued", attempt: 0, dueAt: ago(-3 * 86_400) },
    "Queued · starts in 3 days",
  ],
  [
    { status: "failed", attempt: 5, errorText: "No answer" },
    "Failed after 5 of 5 attempts: No answer",
  ],
  [{ status: "failed", maxAttempts: 1 }, "Failed after 1 of 1 attempt"],
])("a run in one line, case %#", (more, line) => {
  expect(runLine(run(more), NOW)).toBe(line)
})

test.each([
  [400, "under 1 s"],
  [42_000, "42 s"],
  [125_000, "2 min 5 s"],
])("%i ms", (ms, words) => {
  expect(duration(ms)).toBe(words)
})

test("runs stand under their day", () => {
  const days = byDay(
    [
      run(),
      run(),
      run({ createdAt: ago(86_400) }),
      run({ createdAt: ago(3 * 86_400) }),
    ],
    NOW
  )
  expect(days.map(({ day, runs }) => [day, runs.length])).toEqual([
    ["Today", 2],
    ["Yesterday", 1],
    ["Monday 21 December", 1],
  ])
})

const hourly = { every: "hour" as const, nextAt: ago(-3600) }
const jobs: JobsOverview["jobs"] = [
  { jobId: "a", title: "A", schedule: { every: "day", nextAt: ago(-9000) } },
  { jobId: "b", title: "B", schedule: null },
  { jobId: "c", title: "C", schedule: hourly },
]

test("what comes next, soonest first", () => {
  expect(nextUp(jobs).map(({ title }) => title)).toEqual(["C", "A"])
})

describe("what there is to know about a run", () => {
  test("that is over", () => {
    const over = run({
      status: "failed",
      startedAt: ago(50),
      endedAt: ago(8),
      errorCode: "TIMEOUT",
    })
    expect(facts(over, hourly, NOW)).toEqual([
      ["Queued", "Today, 14:01"],
      ["Started", "Today, 14:01"],
      ["Ended", "Today, 14:01"],
      ["Took", "42 s"],
      ["Attempts", "1 of 5"],
      ["Error code", "TIMEOUT"],
      ["Runs", "Every hour"],
      ["Job", "radar.look"],
    ])
  })

  test("that hasn't started, of a job with no clock", () => {
    expect(facts(run({ attempt: 0 }), null, NOW)).toEqual([
      ["Queued", "Today, 14:01"],
      ["Runs", "When something needs it"],
      ["Job", "radar.look"],
    ])
  })
})

test.each([
  ["all", "a", "No runs of A in the last 14 days."],
  ["needs-you", "", "No failed runs need you."],
  ["needs-you", "a", "No failed runs of A need you."],
  ["unfinished", "a", "Nothing of A is running or waiting."],
] as const)("nothing under %s of %s", (only, jobId, words) => {
  const overview = { needsYou: 0, unfinished: 0, quietForMs: 0, jobs }
  expect(none({ only, jobId, overview })).toBe(words)
})
