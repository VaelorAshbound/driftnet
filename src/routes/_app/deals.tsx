import { createFileRoute } from "@tanstack/react-router"
import { HandshakeIcon } from "@phosphor-icons/react"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/deals")({
  head: () => screenTitle("Deals"),
  component: DealsScreen,
})

function DealsScreen() {
  return (
    <TabScreen name="Deals">
      <EmptyScreen icon={<HandshakeIcon />} title="No deals yet">
        When a lead says yes, its deal, invoice and payment are tracked here.
      </EmptyScreen>
    </TabScreen>
  )
}
