// Apart from the fields: every page of the app loads its routes, and those
// need no more than this of Settings.
import type { SectionName } from "../../contract"

/** The legal name is a section like the others here. For the server it isn't:
 *  it has procedures of its own. */
export type SectionId = SectionName | "legal"

export const TITLES: Record<SectionId, string> = {
  identity: "Identity",
  legal: "Legal name",
  company: "Company footer",
  offers: "Offers",
  goals: "Goals",
  schedule: "Schedule",
}

export const isSection = (id: string): id is SectionId =>
  Object.hasOwn(TITLES, id)
