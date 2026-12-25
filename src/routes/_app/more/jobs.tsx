import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { WaitingCard } from "#/modules/foundation/ui/jobs/waiting-card"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const RunList = lazy(() => import("#/modules/foundation/ui/jobs/run-list"))

export const Route = createFileRoute("/_app/more/jobs")({
  head: () => screenTitle("Jobs"),
  component: JobsScreen,
})

function JobsScreen() {
  return (
    <PageScreen name="Jobs" saysOffline>
      <Suspense fallback={<WaitingCard />}>
        <RunList />
      </Suspense>
    </PageScreen>
  )
}
