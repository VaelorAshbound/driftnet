import {
  addLeadEvent,
  recordSightings,
  SightingInput,
} from "#/modules/leads/index.ts"
import type { LeadId } from "#/modules/leads/contract.ts"
import { leadPage } from "#/modules/leads/ui/lead/lead-page.ts"
import { useLeadsPage } from "./leads-page.ts"

const MAP = { id: "sources-places.map", name: "The map" } as const

/** A lead's own page without its looks (DN-73), with our real procedures. */
export function useLeadPage() {
  const openList = useLeadsPage()

  return async function open() {
    const all = await openList()
    const { api, db, host, report } = all
    /** Seen once more: the same lead, for as long as the site is the same. */
    const see = async (
      itemId: string,
      website = "https://quillbrook.example/"
    ) => {
      const access = { hashKey: () => "made up", sources: [MAP] }
      const [answer] = await recordSightings({ db, leads: access }, MAP, [
        SightingInput.parse({
          itemId,
          seenAt: new Date("2026-06-01"),
          kind: "business",
          name: "Quillbrook Ceramics",
          website,
          text: `Post ${itemId}`,
          facts: { type: "post" },
        }),
      ])
      if (!answer?.ok) throw new Error("refused")
      return answer.leadId
    }
    const happens = (leadId: LeadId, key: string) =>
      addLeadEvent(db, {
        leadId,
        type: "outreach.sent",
        key,
        at: new Date("2026-06-01"),
        title: `Line ${key}`,
      })
    const show = async (leadId: string) => {
      const page = leadPage({ leadId, api, report })
      const stop = page.watch(host)
      await all.answers()
      return { page, stop }
    }
    return { ...all, see, happens, show }
  }
}
