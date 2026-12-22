import { createFileRoute } from "@tanstack/react-router"
import { BellIcon } from "@phosphor-icons/react"
import { EmptyScreen, PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/notifications")({
  head: () => screenTitle("Notifications"),
  component: NotificationsScreen,
})

function NotificationsScreen() {
  return (
    <PageScreen name="Notifications">
      <EmptyScreen icon={<BellIcon />} title="No notifications yet">
        What reaches your phone, and when, will be chosen here.
      </EmptyScreen>
    </PageScreen>
  )
}
