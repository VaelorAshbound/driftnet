import { createFileRoute } from "@tanstack/react-router"
import { GearIcon } from "@phosphor-icons/react"
import { EmptyScreen, PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/settings")({
  head: () => screenTitle("Settings"),
  component: SettingsScreen,
})

function SettingsScreen() {
  return (
    <PageScreen name="Settings">
      <EmptyScreen icon={<GearIcon />} title="Nothing to set yet">
        Your details, offers, goals and hours will be set here.
      </EmptyScreen>
    </PageScreen>
  )
}
