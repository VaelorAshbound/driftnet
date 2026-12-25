import { implement } from "@orpc/server"
import { ownerOnly, type RpcContext, sharedError } from "#/modules/foundation"
import { leadsContract } from "../contract.ts"
import { getLead, getSightings, getTimeline } from "../lead/lead.ts"
import { listLeads, readOverview } from "../list/list.ts"
import { addLead } from "../record/add.ts"
import type { LeadsAccess } from "../record/record.ts"
import { setStatus } from "../status/move.ts"

const owner = implement(leadsContract).$context<RpcContext>().use(ownerOnly)

/** This module's procedures (contract.ts), for what src/server gives it. */
export const leadsRouter = ({ sources }: Pick<LeadsAccess, "sources">) => ({
  lead: {
    list: owner.lead.list.handler(({ context: { db }, input }) =>
      listLeads({ db, sources }, input)
    ),
    overview: owner.lead.overview.handler(({ context: { db } }) =>
      readOverview({ db, sources })
    ),
    get: owner.lead.get.handler(({ context: { db }, input }) =>
      getLead({ db, sources }, input.leadId)
    ),
    sightings: owner.lead.sightings.handler(({ context: { db }, input }) =>
      getSightings({ db, sources }, input)
    ),
    timeline: owner.lead.timeline.handler(({ context: { db }, input }) =>
      getTimeline({ db }, input)
    ),
    add: owner.lead.add.handler(async ({ context, input }) => {
      const answer = await addLead(context.db, input)
      if (answer.ok) return answer.added
      if (answer.reason !== "NOT_A_WEBSITE") throw sharedError(answer.reason)
      throw sharedError("VALIDATION_FAILED", {
        data: {
          issues: [{ path: ["website"], message: "This isn't a website." }],
        },
      })
    }),
    setStatus: owner.lead.setStatus.handler(async ({ context, input }) => {
      const set = await setStatus(context.db, input)
      if (!set.ok) throw sharedError(set.reason)
      return { version: set.version }
    }),
  },
})
