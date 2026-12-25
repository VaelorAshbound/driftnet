import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { JOBS } from "#/components/shell/places"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { WaitingCard } from "#/modules/foundation/ui/jobs/waiting-card"

const RunDetails = lazy(
  () => import("#/modules/foundation/ui/jobs/run-details")
)

export const Route = createFileRoute("/_app/more/jobs_/$runId")({
  head: () => screenTitle("Job run"),
  component: RunScreen,
})

function RunScreen() {
  const { runId } = Route.useParams()
  return (
    <PageScreen name="Job run" up={JOBS} saysOffline>
      <Suspense fallback={<WaitingCard />}>
        <RunDetails key={runId} runId={runId} />
      </Suspense>
    </PageScreen>
  )
}
