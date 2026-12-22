import { createFileRoute } from "@tanstack/react-router"
import { PaperPlaneTiltIcon } from "@phosphor-icons/react"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/approve")({
  head: () => screenTitle("Approve"),
  component: ApproveScreen,
})

function ApproveScreen() {
  return (
    <TabScreen name="Approve">
      <EmptyScreen icon={<PaperPlaneTiltIcon />} title="Nothing to approve">
        The engine writes a draft for each good lead, and it waits here until
        you say yes.
      </EmptyScreen>
    </TabScreen>
  )
}
