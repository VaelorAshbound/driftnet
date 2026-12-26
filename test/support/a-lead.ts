import type { Id } from "#/lib/ids.ts"
import type {
  LeadEvent,
  LeadPage,
  LeadRow,
  ShownSighting,
} from "#/modules/leads/contract.ts"

/** The moment its times count from. */
export const NOW = Date.UTC(2026, 5, 15, 12)
/** A made-up one in the list, seen three hours ago. */
export const aLead = (more: Partial<LeadRow> = {}): LeadRow => ({
  leadId: "1" as Id<"Lead">,
  kind: "business",
  name: "Larkhaven Bakery",
  website: "https://larkhaven.example/",
  status: "new",
  lastSeenAt: new Date(NOW - 3 * 60 * 60_000),
  createdAt: new Date(NOW),
  version: 1,
  newest: { sourceName: "The map", line: "Orders by phone only." },
  hasQuestion: false,
  leavesAt: null,
  ...more,
})

/** All of one: a bakery that was seen on the map three hours ago. */
export const aLeadPage = (more: Partial<LeadPage> = {}): LeadPage => ({
  leadId: "1" as Id<"Lead">,
  kind: "business",
  name: "Larkhaven Bakery",
  website: "https://larkhaven.example/",
  category: "bakery",
  country: null,
  status: "new",
  contactedAt: null,
  lastSeenAt: new Date(NOW - 3 * 60 * 60_000),
  createdAt: new Date(NOW),
  version: 1,
  sightings: { items: [aSighting()], nextCursor: null },
  notes: [],
  questions: [],
  joined: [],
  leavesAt: null,
  ...more,
})
export const aSighting = (
  more: Partial<ShownSighting> = {}
): ShownSighting => ({
  sightingId: "s1" as Id<"Sighting">,
  sourceId: "sources-places.map",
  sourceName: "The map",
  itemId: "1",
  seenAt: new Date(NOW - 3 * 60 * 60_000),
  createdAt: new Date(NOW),
  kind: "business",
  name: "Larkhaven Bakery",
  facts: { type: "place", address: "2 Quay Street", city: "Larkhaven" },
  ...more,
})
export const anEvent = (more: Partial<LeadEvent> = {}): LeadEvent => ({
  eventId: "e1" as Id<"LeadEvent">,
  type: "leads.moved",
  at: new Date(NOW - 60 * 60_000),
  createdAt: new Date(NOW),
  title: "Saved",
  detail: null,
  url: null,
  ...more,
})
