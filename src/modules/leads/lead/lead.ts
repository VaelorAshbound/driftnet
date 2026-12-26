// The lead's own page (SPEC-leads L2): what is known, where from, and what
// happened.
import { type Page, PageInput, type PageAsked } from "#/lib/page.ts"
import { sharedError } from "#/modules/foundation"
import type {
  Lead,
  LeadEvent,
  LeadId,
  LeadPage,
  ShownSighting,
} from "../contract.ts"
import type { Queries } from "../db.ts"
import { readNotes } from "../notes/notes.ts"
import { readLead, sightingsPage } from "../record/read.ts"
import { nameOf, type Source } from "../record/sighting.ts"
import { readTimeline } from "../status/events.ts"

type Deps = { db: Queries; sources: readonly Source[] }
type Asked = PageAsked & { leadId: LeadId }

const FIRST_PAGE = PageInput.parse({})

export async function getLead(deps: Deps, asked: LeadId): Promise<LeadPage> {
  const lead = await leadOf(deps.db, asked)
  const [sightings, notes] = await Promise.all([
    shown(deps, lead.leadId, FIRST_PAGE),
    readNotes(deps.db, lead.leadId),
  ])
  return { ...lead, sightings, notes }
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
