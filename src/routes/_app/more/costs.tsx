import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { Card } from "#/components/ui/card"
import { Waiting } from "#/modules/foundation/ui/devices/account-card"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const Costs = lazy(() => import("#/modules/foundation/ui/costs/costs-screen"))

export const Route = createFileRoute("/_app/more/costs")({
  head: () => screenTitle("Costs"),
  component: CostsScreen,
})

function CostsScreen() {
  return (
    <PageScreen name="Costs">
      <Suspense
        fallback={
          <Card>
            <Waiting />
          </Card>
        }
      >
        <Costs />
      </Suspense>
    </PageScreen>
  )
}
