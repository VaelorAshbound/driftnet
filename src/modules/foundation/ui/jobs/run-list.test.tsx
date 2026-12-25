import { RouterContextProvider } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { anyRouter } from "#test/support/any-router.ts"
import type { Id } from "#/lib/ids.ts"
import type { JobRun } from "../../contract.ts"
import { jobsPage, type JobsState } from "./jobs-page.ts"
import RunDetails from "./run-details.tsx"
import RunList from "./run-list.tsx"
import { countOn } from "./run-parts.tsx"
import { WaitingCard } from "./waiting-card.tsx"

// DN-21: what each state of the Jobs pages draws, without a browser. How it
// looks and where the focus goes: run-list.browser.test.tsx.
const NOW = new Date(2026, 11, 24, 14, 2)
const run = (runId: string, more: Partial<JobRun> = {}): JobRun => ({
  runId: runId as Id<"JobRun">,
  jobId: "radar.look",
  title: "Look around",
  status: "done",
  attempt: 1,
  maxAttempts: 5,
  createdAt: NOW,
  dueAt: NOW,
  startedAt: NOW,
  endedAt: NOW,
  summary: "3 new places.",
  errorCode: null,
  errorText: null,
  isDismissed: false,
  ...more,
})
const failed = (id: string, more: Partial<JobRun> = {}) =>
  run(id, { status: "failed", attempt: 5, errorText: "No answer", ...more })
const overview = {
  needsYou: 2,
  unfinished: 0,
  quietForMs: 60_000,
  jobs: [
    {
      jobId: "radar.look",
      title: "Look around",
      schedule: { every: "hour" as const, nextAt: new Date(2026, 11, 24, 15) },
    },
  ],
}

const draw = (page: ReactNode) =>
  renderToString(
    <RouterContextProvider router={anyRouter()}>{page}</RouterContextProvider>
  )
const at = NOW.getTime()
function pageWith(next: Partial<JobsState>) {
  const page = jobsPage()
  const state = { ...page.state(), overview, at, ...next }
  return { ...page, state: () => state }
}
const list = (next: Partial<JobsState> = {}) =>
  draw(<RunList page={pageWith(next)} />)
const details = (next: Partial<JobsState> = {}) =>
  draw(<RunDetails runId="1" page={pageWith(next)} />)

describe("the list", () => {
  test("on the server it says that it loads", () => {
    const html = draw(<RunList />)
    expect(html).toContain("Loading jobs")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("each run is a link to its page, under its day", () => {
    const html = list({ runs: [run("1")] })
    expect(html).toContain('href="/more/jobs/1"')
    expect(html).toContain("Done · 3 new places.")
    expect(html).toContain("Today")
    expect(html).toContain("about <!-- -->15:00")
    expect(html).not.toContain("Retry")
  })

  test("how many failed is on its chip, in words too", () => {
    const html = list({ runs: [run("1")] })
    expect(html).toContain('aria-label="Failed, 2"')
    expect(html).not.toContain('aria-label="Running')
  })

  test("a failed one can be tried again or dismissed, a dismissed one not", () => {
    const html = list({
      runs: [failed("1"), failed("2", { isDismissed: true })],
    })
    expect(html.match(/aria-label="Retry Look around"/g)).toHaveLength(1)
    expect(html).toContain('aria-label="Dismiss Look around"')
    expect(html).toContain("Undo dismiss")
  })

  test("the button that is at it shows it; none can be pressed", () => {
    const html = list({ runs: [failed("1")], busy: "retry-1" })
    expect(html).toContain("Starting it again")
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2)
    expect(list({ runs: [failed("1")], busy: "dismiss-1" })).toContain("Saving")
  })

  test("why it didn't work stands by that run, even when it runs now", () => {
    const said = { text: "Already started.", problem: { runId: "1" } }
    const html = list({ runs: [run("1"), run("2")], said })
    // Read out once, and to be seen once.
    expect(html.match(/Already started\./g)).toHaveLength(2)
  })

  test("nothing under a filter: a way back to all", () => {
    const html = list({ runs: [], only: "needs-you" })
    expect(html).toContain("No failed runs need you.")
    expect(html).toContain("Clear filter")
    expect(list({ runs: [] })).not.toContain("Clear filter")
  })

  test("older ones, and why they didn't come", () => {
    const runs = [run("1")]
    expect(list({ runs })).not.toContain("Show older runs")
    expect(list({ runs, nextCursor: "x", busy: "load-more" })).toContain(
      "Loading older runs"
    )
    const said = { text: "Didn’t go.", problem: { runId: null } }
    expect(list({ runs, said }).match(/Didn’t go\./g)).toHaveLength(2)
  })

  test("new ones above, offline, and a list that didn't come", () => {
    const runs = [run("1")]
    expect(list({ runs, unseen: 1 })).toContain("run<!-- --> · Show")
    expect(list({ runs, unseen: 2 })).toContain("runs<!-- --> · Show")
    expect(list({ runs, offline: true })).toContain("Showing runs as of 14:02.")
    expect(list({ offline: true })).toContain("Changes need a connection.")
    // Read from the device, maybe days later: then with its day.
    const keptAt = new Date(2025, 11, 24, 14, 5).getTime()
    expect(list({ runs, offline: true, keptAt })).toContain(
      "Showing runs as of 24 December at 14:05."
    )
    expect(list({ failed: true })).toContain("Jobs didn’t load.")
  })
})

describe("one run", () => {
  test("says what there is to know, with what can be done", () => {
    const html = details({ runs: [failed("1", { errorCode: "TIMEOUT" })] })
    for (const words of ["Look around", "TIMEOUT", "Every hour", "Retry"])
      expect(html).toContain(words)
    expect(html).toContain("5 of 5")
  })

  test("dismissed, and with its id copied", () => {
    const html = details({
      runs: [failed("1", { isDismissed: true })],
      said: { text: "Run id copied." },
      offline: true,
    })
    for (const words of ["Dismissed", "Copied", "Showing the run as of"])
      expect(html).toContain(words)
  })

  test("on its way, not there, or not to be had", () => {
    expect(draw(<RunDetails runId="1" />)).toContain("Loading the run")
    expect(draw(<WaitingCard />)).toContain("skeleton")
    expect(details({ missing: true })).toContain("isn’t kept any more")
    expect(details({ failed: true })).toContain("The run didn’t load.")
    expect(details({ offline: true })).toContain("Changes need a connection.")
  })
})

describe("the seconds", () => {
  afterEach(() => void vi.useRealTimers())

  test("count for a run that goes on, and only for one", () => {
    vi.useFakeTimers()
    const tick = vi.fn<(now: number) => void>()
    expect(countOn(run("1"), tick)).toBeUndefined()
    const stop = countOn(run("1", { status: "running" }), tick)
    vi.advanceTimersByTime(2_000)
    expect(tick).toHaveBeenCalledTimes(2)
    stop?.()
    vi.advanceTimersByTime(2_000)
    expect(tick).toHaveBeenCalledTimes(2)
  })
})
