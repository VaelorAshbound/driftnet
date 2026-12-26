import { leads, leadSightings } from "../../src/modules/leads/schema.ts"
import type { addSession } from "./test-session.ts"

/** A first page of leads, as long as real ones, so that Lighthouse measures
 *  the list and not "No leads yet" (DN-98). */
export async function addLeads(db: Parameters<typeof addSession>[0]) {
  const now = Date.now()
  for (let nth = 1; nth <= 25; nth += 1) {
    const at = new Date(now - nth * 60 * 60_000)
    const name = `Example Studio ${nth}`
    const website = `https://studio-${nth}.example/`
    const both = { kind: "business", name, website, lastSeenAt: at } as const
    const [lead] = await db
      .insert(leads)
      .values({ ...both, changedAt: at, createdAt: at })
      .returning({ id: leads.id })
    if (!lead) throw new Error("no lead")
    await db.insert(leadSightings).values({
      ...both,
      leadId: lead.id,
      cameWithId: lead.id,
      sourceId: "leads.by-hand",
      itemId: `${nth}`,
      text: "Orders by phone only. The site has no way to book, and the menu is a photo from two years ago.",
      facts: { type: "by-hand" },
      firstSeenAt: at,
    })
  }
}
