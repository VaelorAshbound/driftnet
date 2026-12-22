import { createFileRoute } from "@tanstack/react-router"
import { CoinsIcon } from "@phosphor-icons/react"
import { EmptyScreen, PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/costs")({
  head: () => screenTitle("Costs"),
  component: CostsScreen,
})

function CostsScreen() {
  return (
    <PageScreen name="Costs">
      <EmptyScreen icon={<CoinsIcon />} title="No costs yet">
        What the AI and services cost will be counted here, against your monthly
        cap.
      </EmptyScreen>
    </PageScreen>
  )
}
