// What the Leads list knows at any moment. What it does: leads-page.ts.
import { apiOf } from "#/modules/foundation/client"
import type {
  FirstLeads,
  LeadOverview,
  LeadRow,
  leadsContract,
  LeadStatus,
  LeadView,
} from "../../contract"

export const callApi = apiOf<typeof leadsContract>("leads", [])

/** Why a row is back. `failed`: nothing changed. `silent`: nobody knows.
 *  `changed`: another device was first, with something else. */
export type Note = { kind: "failed" | "silent" | "changed"; to: LeadStatus }

/** What the address says, and its history entry: `words` can be a person's
 *  name, so they are in no address (SPEC-leads, Screens). */
export type Asked = { view: LeadView; sourceId: string; words: string }

export type LeadsState = Asked & {
  /** What is typed: `words` are the ones that were asked for. */
  typed: string
  /** The words are looked for in every view. */
  isEverywhere: boolean
  /** Null until they are here, newest first. */
  rows: LeadRow[] | null
  /** So many on top came while you read further down: not drawn yet. */
  unseen: number
  /** More came than one page has: the list as it is now, for when you ask
   *  for it. What you read stays. */
  held: (Pick<LeadsState, "nextCursor" | "end"> & { rows: LeadRow[] }) | null
  overview: LeadOverview | null
  /** When they came: what "ago" counts from. */
  at: number
  /** The rows answer what was asked before. */
  stale: boolean
  /** They didn't come. `id` finds it in the log, once it is there. */
  failed: { id: string | null } | null
  /** There are more, but not to ask for: of a search through every view. */
  hasRest: boolean
  nextCursor: string | null
  /** The last one of the page before that: the next one starts after it. */
  end: Pick<LeadRow, "leadId" | "createdAt"> | null
  more: "idle" | "busy" | "failed"
  offline: boolean
  /** The row that folds away, and what was decided. */
  leaving: { leadId: string; to: LeadStatus } | null
  /** The one that is back: it fades in. */
  back: string | null
  /** What went wrong with the last decision, by lead. */
  notes: Record<string, Note>
  /** Where the focus goes: a new object each time it has to go there.
   *  `isIfLost`: only when nothing has it. */
  focus: { field: string; isIfLost?: boolean } | null
}

export const START: LeadsState = {
  view: "new",
  sourceId: "",
  words: "",
  typed: "",
  isEverywhere: false,
  rows: null,
  unseen: 0,
  held: null,
  overview: null,
  at: 0,
  stale: false,
  failed: null,
  hasRest: false,
  nextCursor: null,
  end: null,
  more: "idle",
  offline: false,
  leaving: null,
  back: null,
  notes: {},
  focus: null,
}

/** With what the page brought (ADR 0017). */
export const startOf = ({
  page: { items, nextCursor },
  ...first
}: FirstLeads): LeadsState => ({
  ...START,
  ...first,
  rows: items,
  nextCursor,
  end: items.at(-1) ?? null,
})
