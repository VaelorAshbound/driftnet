import { createFileRoute, notFound } from "@tanstack/react-router"
import { screenTitle } from "#/components/shell/screen"
import { isId } from "#/lib/ids"
import { LeadScreen } from "#/modules/leads/ui/lead/lead-screen"

export const Route = createFileRoute("/_app/leads_/$leadId")({
  head: () => screenTitle("Lead"),
  // No lead ever had such an address, so there is no such page.
  beforeLoad: ({ params: { leadId } }) => {
    if (!isId(leadId)) throw notFound()
  },
  component: LeadRoute,
})

function LeadRoute() {
  const { leadId } = Route.useParams()
  return <LeadScreen key={leadId} leadId={leadId} />
}
