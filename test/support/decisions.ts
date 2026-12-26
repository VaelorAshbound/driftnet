import { eq } from "drizzle-orm"
import { vi } from "vite-plus/test"
import type { LeadStatus } from "#/modules/leads/contract.ts"
import { leads } from "#/modules/leads/schema.ts"
import { useLeadsPage } from "./leads-page.ts"

/** The Leads tab, to decide in (DN-70). */
export function useDecisions() {
  const openPage = useLeadsPage()

  return async function open(...made: Parameters<typeof openPage>) {
    const all = await openPage(...made)
    const { db, page, server } = all
    const id = (nth: number) => {
      const leadId = all.ids[nth]
      if (!leadId) throw new Error(`no lead ${nth}`)
      return leadId
    }
    const status = async (nth: number) => {
      const [row] = await db
        .select({ status: leads.status })
        .from(leads)
        .where(eq(leads.id, id(nth)))
      return row?.status
    }
    return {
      ...all,
      id,
      status,
      /** Another device, whatever this one shows. */
      elsewhere: (nth: number, to: LeadStatus, version = 2) =>
        db
          .update(leads)
          .set({ status: to, version })
          .where(eq(leads.id, id(nth))),
      counts: () => page.state().overview?.counts,
      /** The row has folded away. */
      folded: () => vi.waitUntil(() => !page.state().leaving),
      note: (nth: number) => page.state().notes[id(nth)],
      /** Our server does it, and its answer gets lost. */
      loseOne: () => {
        server.after = () => {
          server.after = () => undefined
          throw new Error("lost")
        }
      },
    }
  }
}

type Gate = () => Promise<void> | void

/** The next call waits there until it is let go. */
export function held(
  server: { before: Gate; wait: Gate },
  where: "before" | "wait"
) {
  let go = () => {}
  const until = new Promise<void>((done) => (go = done))
  server[where] = () => {
    server[where] = () => undefined
    return until
  }
  return () => go()
}
export const slow = (server: Parameters<typeof held>[0]) => held(server, "wait")

export const many = (count: number) =>
  Array.from({ length: count }, (_, nth) => ({ name: `Lead ${nth}` }))
