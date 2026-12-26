import { theLeads } from "../list/leads-page"
import { addLead } from "./add-lead"

/** One for the app: what was typed stays while you look at another tab. */
export const theSheet = addLead({
  again: theLeads.on.readAgain,
  find: theLeads.on.find,
})
