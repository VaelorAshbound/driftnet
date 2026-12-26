// Where things are in the Leads list: the ids the focus goes to, and which
// lead stands over which.
import type { LeadRow } from "../../contract"

export const LIST = "leads-list"
export const SEARCH = "leads-search"
export const TRY_AGAIN = "leads-again"
/** Where the next ones come, and its button when they didn't. */
export const END = "leads-end"
export const MORE = "leads-more"
export const rowOf = (leadId: string) => `lead-${leadId}`

type Place = Pick<LeadRow, "createdAt" | "leadId">
/** Newest first, as our server sorts them. */
export const byAge = (a: Place, b: Place) =>
  b.createdAt.getTime() - a.createdAt.getTime() ||
  (a.leadId < b.leadId ? 1 : -1)
export const isOlder = (row: Place, than: Place) =>
  row.leadId !== than.leadId && byAge(row, than) > 0
