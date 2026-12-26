import type { Id } from "#/lib/ids.ts"
import type { LeadRow } from "#/modules/leads/contract.ts"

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
