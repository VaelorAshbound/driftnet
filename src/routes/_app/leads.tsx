import { createFileRoute } from "@tanstack/react-router"
import { PlaceIcon } from "#/components/shell/place-icon"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/leads")({
  head: () => screenTitle("Leads"),
  component: LeadsScreen,
})

function LeadsScreen() {
  return (
    <TabScreen name="Leads">
      <EmptyScreen icon={<PlaceIcon of="/leads" />} title="No leads yet">
        Businesses the engine finds land here with their audit and score, after
        its first search.
      </EmptyScreen>
    </TabScreen>
  )
}
