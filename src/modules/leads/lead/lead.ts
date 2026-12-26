// The lead's own page (SPEC-leads L2): what is known, where from, and what
// happened.
import { desc, eq } from "void/db"
import { type Page, PageInput, type PageAsked } from "#/lib/page.ts"
import { sharedError, timedQuery } from "#/modules/foundation"
import type {
  Lead,
  LeadEvent,
  LeadId,
  LeadPage,
  ShownSighting,
} from "../contract.ts"
import type { Queries } from "../db.ts"
import { leavesAt } from "../forget/leaves.ts"
import { readRowsOf } from "../list/rows.ts"
import { readNotes } from "../notes/notes.ts"
import { readLead, sightingsPage } from "../record/read.ts"
import { nameOf, type Source } from "../record/sighting.ts"
import { questionsOf } from "../same/questions.ts"
import { leadJoins, leads } from "../schema.ts"
import { readTimeline } from "../status/events.ts"

type Deps = { db: Queries; sources: readonly Source[] }
type Asked = PageAsked & { leadId: LeadId }

const FIRST_PAGE = PageInput.parse({})

export async function getLead(deps: Deps, asked: LeadId): Promise<LeadPage> {
  const lead = await leadOf(deps.db, asked)
  const [sightings, notes, questions, joined, leaving] = await Promise.all([
    shown(deps, lead.leadId, FIRST_PAGE),
    readNotes(deps.db, lead.leadId),
    readQuestions(deps, lead.leadId),
    readJoined(deps, lead.leadId),
    readLeavesAt(deps, lead.leadId),
  ])
  return { ...lead, sightings, notes, questions, joined, leavesAt: leaving }
}

async function readLeavesAt({ db }: Deps, leadId: LeadId) {
  const [lead] = await timedQuery("leads.read-leaves-at", () =>
    db
      .select({ at: leavesAt(db, new Date()) })
      .from(leads)
      .where(eq(leads.id, leadId))
  )
  return lead?.at ?? null
}

const readJoined = ({ db }: Deps, leadId: LeadId) =>
  timedQuery("leads.read-joined", () =>
    db
      .select({
        leadId: leads.id,
        name: leads.name,
        joinedAt: leadJoins.joinedAt,
      })
      .from(leads)
      .innerJoin(leadJoins, eq(leadJoins.leadId, leads.id))
      .where(eq(leads.mergedIntoId, leadId))
      .orderBy(desc(leadJoins.joinedAt))
  )

async function readQuestions(
  deps: Deps,
  leadId: LeadId
): Promise<LeadPage["questions"]> {
  const questions = await timedQuery("leads.read-questions", () =>
    questionsOf(deps.db, leadId)
  )
  if (questions.length === 0) return []
  const others = await readRowsOf(
    deps,
    questions.map(({ otherId }) => otherId)
  )
  return questions.flatMap(({ otherId, because }) => {
    const other = others.find((row) => row.leadId === otherId)
    // Deleted between the two reads.
    return other ? [{ other, because }] : []
  })
}

export async function getSightings(
  deps: Deps,
  { leadId, ...page }: Asked
): Promise<Page<ShownSighting>> {
  const lead = await leadOf(deps.db, leadId)
  return shown(deps, lead.leadId, page)
}

export async function getTimeline(
  { db }: Pick<Deps, "db">,
  { leadId, ...page }: Asked
): Promise<Page<LeadEvent>> {
  const lead = await leadOf(db, leadId)
  return readTimeline(db, lead.leadId, page)
}

async function leadOf(db: Queries, leadId: LeadId): Promise<Lead> {
  const answer = await readLead(db, leadId)
  if (!answer.ok) throw sharedError(answer.reason)
  return answer.lead
}

async function shown(
  { db, sources }: Deps,
  leadId: LeadId,
  page: PageAsked
): Promise<Page<ShownSighting>> {
  const { items, nextCursor } = await sightingsPage(db, leadId, page)
  return {
    items: items.map((sighting) => ({
      ...sighting,
      sourceName: nameOf(sources, sighting.sourceId),
    })),
    nextCursor,
  }
}
