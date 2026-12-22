import { createFileRoute } from "@tanstack/react-router"
import { ListIcon } from "@phosphor-icons/react"
import { EmptyScreen, PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/")({
  head: () => screenTitle("More"),
  component: MoreScreen,
})

function MoreScreen() {
  return (
    <PageScreen name="More">
      <EmptyScreen icon={<ListIcon />} title="More">
        Settings, sign-in, notifications, jobs and costs.
      </EmptyScreen>
    </PageScreen>
  )
}
