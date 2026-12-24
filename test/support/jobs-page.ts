import { createRouterClient } from "@orpc/server"
import { afterEach, vi } from "vite-plus/test"
import { z } from "zod"
import { type Id, newId } from "#/lib/ids.ts"
import { defineJob } from "#/modules/foundation"
import { foundationRouter } from "#/modules/foundation/api/router.ts"
import { jobRuns } from "#/modules/foundation/schema.ts"
import { jobsPage } from "#/modules/foundation/ui/jobs/jobs-page.ts"
import { type callApi, refusal } from "#/modules/foundation/ui/rpc-call.ts"
import { callOf } from "./context.ts"
import { newJobs } from "./jobs.ts"

const job = (
  id: `${"radar" | "outreach"}.${string}`,
  title: string,
  more = {}
) =>
  defineJob({
    id,
    title,
    payload: z.object({}),
    maxAttempts: 5,
    timeoutSeconds: 10,
    run: async () => ({ status: "done" }),
    ...more,
  })
const JOBS = [
  job("radar.look", "Look around", { schedule: { every: "day", hour: 3 } }),
  job("outreach.send", "Send"),
]

type NewRun = Partial<typeof jobRuns.$inferInsert>
export const FAILED: NewRun = {
  status: "failed",
  attempt: 5,
  errorCode: "TIMEOUT",
  errorText: "No answer",
}

/** The Jobs pages without their looks (DN-21), with our real procedures. */
export function useJobsPage() {
  const leave: (() => void)[] = []
  afterEach(() => {
    for (const go of leave.splice(0)) go()
    vi.useRealTimers()
  })

  /** These runs, newest first. */
  return async function open(...runs: NewRun[]) {
    const jobs = await newJobs(...JOBS)
    const start = Date.now()
    let nth = 0
    const add = async (run: NewRun = {}, ageMinutes = -1) => {
      const [row] = await jobs.db
        .insert(jobRuns)
        .values({
          jobId: "radar.look",
          idempotencyKey: `run ${(nth += 1)}`,
          payloadHash: "",
          payload: {},
          status: "done",
          createdAt: new Date(start - ageMinutes * 60_000),
          ...run,
        })
        .returning({ id: jobRuns.id })
      return row?.id as Id<"JobRun">
    }
    const ids: Id<"JobRun">[] = []
    for (const run of runs) ids.push(await add(run, ids.length))

    /** What our server is like: `asked` counts the calls that reach it. */
    const server = { signedIn: true, works: true, asked: 0 }
    const ours = createRouterClient(foundationRouter, {
      context: () =>
        callOf({
          db: jobs.db,
          jobs,
          readSession: async () => ({
            cookies: [],
            ...(server.signedIn && {
              session: {
                ownerId: newId(),
                sessionId: newId(),
                method: "passkey" as const,
                expiresAt: new Date(start + 60 * 60_000),
              },
            }),
          }),
        }),
    })
    const api: typeof callApi = async (ask) => {
      server.asked += 1
      if (!server.works) return { kind: "failed" }
      try {
        return { kind: "done", value: await ask(ours as never) }
      } catch (error) {
        return refusal(error)
      }
    }

    /** A window that shows this page. */
    function show(page: ReturnType<typeof jobsPage>, onLine = true) {
      const replace = vi.fn<(to: string | URL) => void>()
      const document = Object.assign(new EventTarget(), {
        visibilityState: "visible" as DocumentVisibilityState,
      })
      const host = Object.assign(new EventTarget(), {
        navigator: { onLine },
        location: { pathname: "/more/jobs", search: "", replace },
        document,
        scrollY: 0,
        scrollTo: vi.fn<(options: { top: number }) => void>(),
      })
      const stop = page.watch(host)
      leave.push(stop)
      return {
        page,
        host,
        replace,
        stop,
        comeBack: () => document.dispatchEvent(new Event("visibilitychange")),
        connect: (now: boolean) => {
          host.navigator.onLine = now
          host.dispatchEvent(new Event(now ? "online" : "offline"))
        },
        ids: () => page.state().runs?.map((run) => run.runId),
      }
    }
    const list = async () => {
      const shown = show(jobsPage({ api }))
      await vi.waitUntil(() => shown.page.state().runs !== null)
      return shown
    }
    return { ...jobs, api, add, ids, server, show, list }
  }
}
