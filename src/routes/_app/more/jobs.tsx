import { createFileRoute } from "@tanstack/react-router"
import { StackIcon } from "@phosphor-icons/react"
import { EmptyScreen, PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/jobs")({
  head: () => screenTitle("Jobs"),
  component: JobsScreen,
})

function JobsScreen() {
  return (
    <PageScreen name="Jobs">
      <EmptyScreen icon={<StackIcon />} title="No jobs yet">
        Searches, audits and sends that run in the background will be listed
        here.
      </EmptyScreen>
    </PageScreen>
  )
}
