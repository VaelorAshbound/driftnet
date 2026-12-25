import { createRouterClient } from "@orpc/server"
import { afterEach, vi } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { foundationRouter } from "#/modules/foundation/api/router.ts"
import { type callApi, refusal } from "#/modules/foundation/ui/rpc-call.ts"
import { sectionPage } from "#/modules/foundation/ui/settings/section-page.ts"
import type { SectionId } from "#/modules/foundation/ui/settings/sections.ts"
import { settingsListPage } from "#/modules/foundation/ui/settings/settings-list-page.ts"
import { callOf } from "./context.ts"
import { freshDatabase } from "./database.ts"

/** The Settings pages without their looks (DN-22), with our real
 *  procedures. */
export function useSettingsPages() {
  const leave: (() => void)[] = []
  afterEach(() => {
    for (const go of leave.splice(0)) go()
    vi.restoreAllMocks()
  })

  return async function open() {
    const db = await freshDatabase()
    /** What our server is like. `asked`: the calls that reach it. `loses`:
     *  the next answer doesn't come back. `holds`: answers wait for it. */
    const server = {
      signedIn: true,
      works: true,
      loses: false,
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
      if (!server.works) return { kind: "failed" }
      try {
        const value = await ask(ours as never)
        await server.holds
        if (!server.loses) return { kind: "done", value }
        server.loses = false
        return { kind: "failed" }
      } catch (error) {
        return refusal(error)
      }
    }

    /** A window that shows this page. */
    function show(page: { watch: (host: never) => () => void }) {
      const replace = vi.fn<(to: string | URL) => void>()
      const document = Object.assign(new EventTarget(), {
        visibilityState: "visible" as DocumentVisibilityState,
      })
      const host = Object.assign(new EventTarget(), {
        navigator: { onLine: true },
        location: { pathname: "/more/settings", search: "", replace },
        document,
      })
      const stop = page.watch(host as never)
      leave.push(stop)
      return {
        replace,
        stop,
        comeBack: () => document.dispatchEvent(new Event("visibilitychange")),
        connect: (now: boolean) => {
          host.navigator.onLine = now
          host.dispatchEvent(new Event(now ? "online" : "offline"))
        },
      }
    }

    /** Another device: it knows nothing of what the first one has. */
    const device = () => {
      const list = settingsListPage({ api })
      return {
        list,
        section: async (id: SectionId) => {
          const page = sectionPage(id, { api, list })
          const shown = show(page)
          await vi.waitUntil(() => page.state().loaded || page.state().failed)
          return {
            page,
            ...shown,
            type: (key: string, text: string) =>
              page.form.setFieldValue(`fields.${key}`, text),
          }
        },
      }
    }
    return { db, ours, api, server, show, device }
  }
}
