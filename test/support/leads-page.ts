import { createRouterClient } from "@orpc/server"
import { eq } from "drizzle-orm"
import { afterEach, vi } from "vite-plus/test"
import { lookAgain } from "#/modules/foundation/ui/page-watch.ts"
import { refusal } from "#/modules/foundation/ui/rpc-call.ts"
import { leadsRouter } from "#/modules/leads/api/router.ts"
import type { LeadId } from "#/modules/leads/contract.ts"
import { recordSightings, SightingInput } from "#/modules/leads/index.ts"
import { leads } from "#/modules/leads/schema.ts"
import {
  type Asked,
  type callApi,
  leadsPage,
} from "#/modules/leads/ui/list/leads-page.ts"
import { ownersCall } from "./context.ts"
import { freshDatabase } from "./database.ts"

export { pageGoes } from "#/modules/foundation/ui/leaving.ts"

const SOURCES = [
  { id: "sources-places.map", name: "The map" },
  { id: "sources-jobs.board", name: "The board" },
] as const
const access = { hashKey: () => "made up", sources: SOURCES }

type NewLead = Partial<typeof leads.$inferInsert> & { source?: 0 | 1 }

/** The Leads tab without its looks (DN-69), with our real procedures. */
export function useLeadsPage() {
  const leave: (() => void)[] = []
  afterEach(() => {
    for (const go of leave.splice(0)) go()
    vi.useRealTimers()
  })

  /** These leads, newest first. */
  return async function open(...made: NewLead[]) {
    const db = await freshDatabase()
    const start = Date.now()
    let nth = 0
    const add = async (
      { source = 0, ...row }: NewLead = {},
      ageMinutes = -1
    ) => {
      const from = SOURCES[source]
      const name = row.name ?? `Lead ${(nth += 1)}`
      const [answer] = await recordSightings({ db, leads: access }, from, [
        SightingInput.parse({
          itemId: `item ${name}`,
          seenAt: new Date(start),
          kind: "business",
          name,
          facts: { type: "place" },
        }),
      ])
      if (!answer?.ok) throw new Error("refused")
      const createdAt = new Date(start - ageMinutes * 60_000)
      await db
        .update(leads)
        .set({ createdAt, ...row })
        .where(eq(leads.id, answer.leadId))
      return answer.leadId
    }
    const ids: LeadId[] = []
    for (const lead of made) ids.push(await add(lead, ids.length))

    /** What our server is like: `asked` are the calls that reach it. */
    const server = {
      signedIn: true,
      works: true,
      /** So many calls from now on fail. */
      fails: 0,
      /** What they get then. */
      no: { kind: "failed" } as Awaited<ReturnType<typeof callApi>>,
      /** The one that fails, by its name. */
      failsAt: "",
      asked: [] as string[],
      answered: 0,
      /** One call after the other, in the order they were made. */
      isOneByOne: false,
      /** What a call waits for before our server does it. */
      before: (): Promise<void> | void => undefined,
      /** So many it has done, whether their answer is here or not. */
      done: 0,
      /** What an answer waits for, as it was when it was asked for. */
      wait: (): Promise<void> | void => undefined,
      /** What happens right after our server has read it. */
      after: (): Promise<void> | void => undefined,
    }
    const ours = createRouterClient(leadsRouter(access), {
      context: () => ownersCall({ db }),
      interceptors: [
        async (options) => {
          const name = options.path.join(".")
          server.asked.push(name)
          if (name === server.failsAt) throw new Error("It fails")
          return options.next()
        },
      ],
    })
    const answer = async (
      ask: Parameters<typeof callApi>[0]
    ): ReturnType<typeof callApi> => {
      if (!server.signedIn) return { kind: "signed-out" }
      if (!server.works) return { kind: "failed" }
      if (server.fails > 0) {
        server.fails -= 1
        await server.wait()
        return server.no
      }
      try {
        const isLate = server.wait()
        const isFree = server.before()
        if (isFree) await isFree
        const value = await ask(ours as never)
        server.done += 1
        await isLate
        await server.after()
        return { kind: "done", value }
      } catch (error) {
        return refusal(error)
      }
    }
    let before: Promise<unknown> = Promise.resolve()
    let askedFor = 0
    const api = (async (ask: Parameters<typeof callApi>[0]) => {
      askedFor += 1
      const mine = server.isOneByOne
        ? before.then(() => answer(ask))
        : answer(ask)
      before = mine
      const got = await mine
      server.answered += 1
      return got
    }) as typeof callApi

    const report = vi.fn(async () => "0193c7d2")
    /** The messages over the page, and the last Undo. */
    const said = {
      told: [] as string[],
      last: "",
      undo: () => {},
      open: () => {},
    }
    const say = {
      done: (title: string, name: string, undo: () => void) => {
        said.last = `${title}: ${name}`
        said.undo = undo
      },
      tell: (title: string, text: string, open = () => {}) => {
        said.told.push(`${title}: ${text}`)
        said.open = open
      },
      close: () => void (said.last = ""),
    }
    const page = leadsPage({ api, report, say })
    const replace = vi.fn<(to: string | URL) => void>()
    const document = Object.assign(new EventTarget(), {
      visibilityState: "visible" as DocumentVisibilityState,
    })
    const host = Object.assign(new EventTarget(), {
      navigator: { onLine: true },
      location: { pathname: "/leads", search: "", replace },
      document,
      scrollY: 0,
      scrollTo: vi.fn<(options: { top: number }) => void>(),
    })
    const watch = () => {
      const stop = page.watch(host)
      leave.push(stop)
      return stop
    }
    const settled = () =>
      vi.waitUntil(
        () => !page.state().stale && (page.state().rows ?? page.state().failed)
      )
    return {
      db,
      add,
      ids,
      server,
      /** For another part of the tab, with the same server and messages. */
      api,
      /** The same calls, as another device makes them. */
      ours,
      say,
      page,
      host,
      report,
      said,
      watch,
      settled,
      /** Everything that was asked for is answered. */
      answers: () =>
        vi.waitUntil(() => askedFor > 0 && server.answered === askedFor),
      /** Refresh, by hand. */
      lookAgain,
      /** The tab, opened at this address. */
      show: async (asked: Partial<Asked> = {}) => {
        void page.open({ view: "new", sourceId: "", words: "", ...asked })
        const stop = watch()
        await settled()
        return stop
      },
      comeBack: () => document.dispatchEvent(new Event("visibilitychange")),
      connect: (now: boolean) => {
        host.navigator.onLine = now
        host.dispatchEvent(new Event(now ? "online" : "offline"))
      },
      seen: () =>
        page
          .state()
          .rows?.slice(page.state().unseen)
          .map(({ leadId }) => leadId),
    }
  }
}
