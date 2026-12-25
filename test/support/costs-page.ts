// The Costs screen without its looks (DN-25): our real procedures.
import { createRouterClient } from "@orpc/server"
import { afterEach, vi } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { foundationRouter } from "#/modules/foundation/api/router.ts"
import { costsPage } from "#/modules/foundation/ui/costs/costs-page.ts"
import type { errorReporter } from "#/modules/foundation/ui/error-reporting.ts"
import { type callApi, refusal } from "#/modules/foundation/ui/rpc-call.ts"
import { spendEntries } from "../../src/modules/foundation/schema.ts"
import { callOf } from "./context.ts"
import { freshDatabase } from "./database.ts"

export function useCostsPage() {
  const leave: (() => void)[] = []
  afterEach(() => {
    for (const go of leave.splice(0)) go()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  return async function open({ works = true, onLine = true } = {}) {
    const db = await freshDatabase()
    /** `loses`: the next answer doesn't come back. `worksFor`: so many more.
     *  `holds`: they wait. */
    const server = {
      signedIn: true,
      works,
      worksFor: Infinity,
      loses: false,
      refuses: undefined as Awaited<ReturnType<typeof refusal>> | undefined,
      asked: 0,
      holds: Promise.resolve(),
    }
    const ours = createRouterClient(foundationRouter, {
      context: () =>
        callOf({
          db,
          readSession: async () => ({
            cookies: [],
            ...(server.signedIn && {
              session: {
                ownerId: newId(),
                sessionId: newId(),
                method: "passkey" as const,
                expiresAt: new Date(Date.now() + 60 * 60_000),
              },
            }),
          }),
        }),
    })
    const api: typeof callApi = async (ask) => {
      server.asked += 1
      const { holds, refuses } = server
      if (!server.works || (server.worksFor -= 1) < 0) return { kind: "failed" }
      if (refuses) return refuses
      try {
        const value = await ask(ours as never)
        await holds
        if (!server.loses) return { kind: "done", value }
        server.loses = false
        return { kind: "failed" }
      } catch (error) {
        return refusal(error)
      }
    }
    const report = vi.fn<typeof errorReporter.report>(async () => undefined)
    const replace = vi.fn<(to: string | URL) => void>()
    const document = Object.assign(new EventTarget(), {
      visibilityState: "visible" as DocumentVisibilityState,
    })
    const host = Object.assign(new EventTarget(), {
      navigator: { onLine },
      location: { pathname: "/more/costs", search: "", replace },
      document,
    })
    /** Where the focus is. */
    const at = { field: "" }
    const page = costsPage({ api, report, focused: () => at.field })
    const settled = () => vi.waitUntil(() => !page.state().busy)
    let nth = 0
    return {
      db,
      server,
      ours,
      page,
      at,
      report,
      replace,
      settled,
      start: async () => {
        leave.push(page.watch(host as never))
        await vi.waitUntil(() => page.state().view || page.state().failed)
      },
      spend: (cents: number, createdAt = new Date()) =>
        db.insert(spendEntries).values({
          service: "openrouter",
          task: "outreach.draft",
          key: `${(nth += 1)}`,
          status: "settled",
          micros: cents * 10_000,
          createdAt,
        }),
      type: (value: string) => page.on.type({ currentTarget: { value } }),
      pick: (value: string) => page.on.pick({ currentTarget: { value } }),
      save: async () => {
        page.on.submit({ preventDefault: () => undefined })
        await settled()
      },
      comeBack: () => document.dispatchEvent(new Event("visibilitychange")),
      connect: (now: boolean) => {
        host.navigator.onLine = now
        host.dispatchEvent(new Event(now ? "online" : "offline"))
      },
    }
  }
}
