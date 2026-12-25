import { createFileRoute } from "@tanstack/react-router"
import { PlaceIcon } from "#/components/shell/place-icon"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/approve")({
  head: () => screenTitle("Approve"),
  component: ApproveScreen,
})

function ApproveScreen() {
  return (
    <TabScreen name="Approve">
      <EmptyScreen
        icon={<PlaceIcon of="/approve" />}
        title="Nothing to approve"
      >
        The engine writes a draft for each good lead, and it waits here until
        you say yes.
      </EmptyScreen>
    </TabScreen>
  )
}
