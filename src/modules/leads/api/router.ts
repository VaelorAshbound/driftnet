import { implement } from "@orpc/server"
import { ownerOnly, type RpcContext, sharedError } from "#/modules/foundation"
import { leadsContract } from "../contract.ts"
import { listLeads, readOverview } from "../list/list.ts"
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
    setStatus: owner.lead.setStatus.handler(async ({ context, input }) => {
      const set = await setStatus(context.db, input)
      if (!set.ok) throw sharedError(set.reason)
      return { version: set.version }
    }),
  },
})
