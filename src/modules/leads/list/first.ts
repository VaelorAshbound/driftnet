import { PageInput } from "#/lib/page.ts"
import type { FirstLeads } from "../contract.ts"
import { listLeads, readOverview } from "./list.ts"
import type { RowDeps } from "./rows.ts"

const FIRST_PAGE = PageInput.parse({})

/** What the list would ask for first, for the page that brings it along. */
export async function readFirstLeads(
  deps: RowDeps,
  { view, sourceId }: Pick<FirstLeads, "view" | "sourceId">
): Promise<FirstLeads> {
  const [page, overview] = await Promise.all([
    listLeads(deps, { ...FIRST_PAGE, view, ...(sourceId && { sourceId }) }),
    readOverview(deps),
  ])
  return { view, sourceId, page, overview, at: Date.now() }
}
