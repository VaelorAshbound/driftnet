import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { WaitingCard } from "#/modules/foundation/ui/settings/waiting-card"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const SettingsSections = lazy(
  () => import("#/modules/foundation/ui/settings/settings-list")
)

export const Route = createFileRoute("/_app/more/settings")({
  head: () => screenTitle("Settings"),
  component: SettingsScreen,
})

function SettingsScreen() {
  return (
    <PageScreen name="Settings">
      <Suspense fallback={<WaitingCard />}>
        <SettingsSections />
      </Suspense>
    </PageScreen>
  )
}
