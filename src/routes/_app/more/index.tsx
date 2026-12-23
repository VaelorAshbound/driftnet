import { createFileRoute } from "@tanstack/react-router"
import { MoreHub } from "#/components/shell/more-hub"
import { TABS } from "#/components/shell/places"
import { RefreshHere } from "#/components/shell/refresh-button"
import { PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/")({
  head: () => screenTitle("More"),
  component: MoreScreen,
})

function MoreScreen() {
  return (
    <PageScreen name="More" up={TABS[0]} action={<RefreshHere />}>
      <MoreHub />
    </PageScreen>
  )
}
