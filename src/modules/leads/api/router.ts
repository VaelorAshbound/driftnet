import { implement } from "@orpc/server"
import { ownerOnly, type RpcContext, sharedError } from "#/modules/foundation"
import { leadsContract } from "../contract.ts"
import { alsoTheirs } from "../forget/also-theirs.ts"
import { eraseLead } from "../forget/erase.ts"
import { getLead, getSightings, getTimeline } from "../lead/lead.ts"
import { joinLeads } from "../join/join.ts"
import { takeApart } from "../join/take-apart.ts"
import { listLeads, readOverview } from "../list/list.ts"
import { MOST_NOTES, removeNote, saveNote } from "../notes/notes.ts"
import { addLead } from "../record/add.ts"
import type { LeadsAccess } from "../record/record.ts"
import { updateLead } from "../record/update.ts"
import { refuse } from "../same/questions.ts"
import { setStatus } from "../status/move.ts"

const owner = implement(leadsContract).$context<RpcContext>().use(ownerOnly)

const NO_ROOM = `A lead has room for ${MOST_NOTES} notes.`

/** In plain words, for the field it is about. */
const doesntFit = (field: string, message: string) =>
  sharedError("VALIDATION_FAILED", {
    data: { issues: [{ path: [field], message }] },
  })

const notAWebsite = () => doesntFit("website", "This isn't a website.")

/** This module's procedures (contract.ts), for what src/server gives it. */
export const leadsRouter = ({ sources, hashKey }: LeadsAccess) => ({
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
      const answer = await addLead({ db: context.db, hashKey }, input)
      if (answer.ok) return answer.added
      if (answer.reason === "NOT_A_WEBSITE") throw notAWebsite()
      if (answer.reason === "TOO_MANY") throw doesntFit("note", NO_ROOM)
      throw sharedError(answer.reason)
    }),
    update: owner.lead.update.handler(async ({ context, input }) => {
      const answer = await updateLead({ db: context.db, hashKey }, input)
      if (answer.ok) return answer.updated
      if (answer.reason === "NOT_A_WEBSITE") throw notAWebsite()
      throw sharedError(answer.reason)
    }),
    setStatus: owner.lead.setStatus.handler(async ({ context, input }) => {
      const set = await setStatus(context.db, input)
      if (!set.ok) throw sharedError(set.reason)
      return { version: set.version }
    }),
    alsoTheirs: owner.lead.alsoTheirs.handler(async ({ context, input }) => {
      const found = await alsoTheirs({ db: context.db, sources }, input.leadId)
      if (!found.ok) throw sharedError(found.reason)
      return found.also
    }),
    erase: owner.lead.erase.handler(({ context: { db }, input }) =>
      eraseLead({ db, hashKey }, input)
    ),
  },
  same: {
    join: owner.same.join.handler(async ({ context, input }) => {
      const joined = await joinLeads(context.db, input)
      if (!joined.ok) throw sharedError(joined.reason)
      return { leadId: joined.leadId, version: joined.version }
    }),
    takeApart: owner.same.takeApart.handler(async ({ context, input }) => {
      const apart = await takeApart(context.db, input.joinedId)
      if (!apart.ok) throw sharedError(apart.reason)
      return { changed: apart.changed }
    }),
    refuse: owner.same.refuse.handler(async ({ context, input }) => {
      const refused = await refuse(context.db, input)
      if (!refused.ok) throw sharedError(refused.reason)
      return { changed: refused.changed }
    }),
  },
  note: {
    save: owner.note.save.handler(async ({ context, input }) => {
      const saved = await saveNote(context.db, input)
      if (saved.ok) return { version: saved.version }
      if (saved.reason === "TOO_MANY") throw doesntFit("text", NO_ROOM)
      throw sharedError(saved.reason)
    }),
    remove: owner.note.remove.handler(async ({ context, input }) => {
      const removed = await removeNote(context.db, input)
      if (removed.ok) return { changed: removed.changed }
      if (removed.reason === "TOO_MANY") throw doesntFit("isRemoved", NO_ROOM)
      throw sharedError(removed.reason)
    }),
  },
})
