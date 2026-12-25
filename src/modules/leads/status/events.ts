import { and, desc, eq } from "void/db"
import { type Page, type PageAsked, toPage } from "#/lib/page.ts"
import { type ModuleId, timedQuery } from "#/modules/foundation"
import type { LeadEvent } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { isAfter } from "../newest.ts"
import { leadEvents, type LeadId, leads } from "../schema.ts"

export type LeadEventInput = {
  leadId: LeadId
  type: `${ModuleId}.${string}`
  /** From what happened, never from the attempt. */
  key: string
  at: Date
  /** What the owner reads, at most 120. */
  title: string
  /** At most 500. */
  detail?: string
  /** A page of the app. */
  url?: `/${string}`
}
export type EventAdded =
  | { ok: true; isNew: boolean }
  | { ok: false; reason: "NOT_FOUND" | "IDEMPOTENCY_KEY_REUSED" }

/** One line of a lead's timeline. Sent again with the same content it stays
 *  one; other content with the same key is refused. */
export const addLeadEvent = (
  db: Database,
  event: LeadEventInput
): Promise<EventAdded> =>
  timedQuery("leads.add-event", () =>
    db.transaction((tx) => addOnce(tx, event))
  )

/** Without half an emoji, where somebody cut the text: the database would keep
 *  another character, and the same call again would look like a new one. */
const whole = (text: string) => text.replace(/\p{Cs}/gu, "")

async function addOnce(
  tx: Queries,
  { leadId, type, key, at, title, detail, url }: LeadEventInput
): Promise<EventAdded> {
  // It can't be deleted until the line is in.
  const [lead] = await tx
    .select({ id: leads.id })
    .from(leads)
    .where(eq(leads.id, leadId))
    .for("key share")
  if (!lead) return { ok: false, reason: "NOT_FOUND" }
  const line = {
    at,
    title: whole(title),
    detail: detail === undefined ? null : whole(detail),
    url: url ?? null,
  }
  const added = await tx
    .insert(leadEvents)
    .values({
      ...line,
      type,
      key,
      leadId: lead.id,
      calledWithId: leadId,
      cameWithId: lead.id,
    })
    .onConflictDoNothing()
    .returning({ id: leadEvents.id })
  if (added.length > 0) return { ok: true, isNew: true }
  const [before] = await tx
    .select({
      at: leadEvents.at,
      title: leadEvents.title,
      detail: leadEvents.detail,
      url: leadEvents.url,
    })
    .from(leadEvents)
    .where(
      and(
        eq(leadEvents.calledWithId, leadId),
        eq(leadEvents.type, type),
        eq(leadEvents.key, key)
      )
    )
  return JSON.stringify(before) === JSON.stringify(line)
    ? { ok: true, isNew: false }
    : { ok: false, reason: "IDEMPOTENCY_KEY_REUSED" }
}

/** Newest first, by when a line was written: that is how they were told. */
export async function readTimeline(
  db: Queries,
  leadId: LeadId,
  { cursor, limit }: PageAsked
): Promise<Page<LeadEvent>> {
  const { id, type, at, createdAt, title, detail, url } = leadEvents
  const rows = await timedQuery("leads.timeline", () =>
    db
      .select({ id, type, at, createdAt, title, detail, url })
      .from(leadEvents)
      .where(and(eq(leadEvents.leadId, leadId), isAfter(leadEvents, cursor)))
      .orderBy(desc(createdAt), desc(id))
      .limit(limit + 1)
  )
  const { items, nextCursor } = toPage(rows, limit)
  return {
    items: items.map(({ id: eventId, ...line }) => ({ eventId, ...line })),
    nextCursor,
  }
}
