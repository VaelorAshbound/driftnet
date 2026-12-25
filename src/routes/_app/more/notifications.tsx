import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { Card } from "#/components/ui/card"
import { Waiting } from "#/modules/foundation/ui/devices/account-card"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const Notifications = lazy(
  () => import("#/modules/foundation/ui/notifications/notifications-screen")
)

export const Route = createFileRoute("/_app/more/notifications")({
  head: () => screenTitle("Notifications"),
  component: NotificationsScreen,
})

function NotificationsScreen() {
  return (
    <PageScreen name="Notifications">
      <Suspense
        fallback={
          <Card>
            <Waiting />
          </Card>
        }
      >
        <Notifications />
      </Suspense>
    </PageScreen>
  )
}
