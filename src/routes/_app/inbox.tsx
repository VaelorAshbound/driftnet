import { createFileRoute } from "@tanstack/react-router"
import { PlaceIcon } from "#/components/shell/place-icon"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/inbox")({
  head: () => screenTitle("Inbox"),
  component: InboxScreen,
})

function InboxScreen() {
  return (
    <TabScreen name="Inbox">
      <EmptyScreen icon={<PlaceIcon of="/inbox" />} title="No replies yet">
        Replies to your emails arrive here, newest first, once the first draft
        goes out.
      </EmptyScreen>
    </TabScreen>
  )
}
