import { createFileRoute } from "@tanstack/react-router"
import { HouseIcon } from "@phosphor-icons/react"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"
import { MoreButton } from "#/components/shell/top-bar"

export const Route = createFileRoute("/_app/")({
  head: () => screenTitle("Today"),
  component: TodayScreen,
})

function TodayScreen() {
  return (
    <TabScreen name="Today" top={<MoreButton />}>
      <EmptyScreen icon={<HouseIcon />} title="All clear">
        Drafts to approve, new replies and money coming in show up here, once
        the engine runs.
      </EmptyScreen>
    </TabScreen>
  )
}
