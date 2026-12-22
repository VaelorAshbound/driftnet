import { createFileRoute } from "@tanstack/react-router"
import { ChatCircleIcon } from "@phosphor-icons/react"
import { EmptyScreen, TabScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/inbox")({
  head: () => screenTitle("Inbox"),
  component: InboxScreen,
})

function InboxScreen() {
  return (
    <TabScreen name="Inbox">
      <EmptyScreen icon={<ChatCircleIcon />} title="No replies yet">
        Replies to your emails arrive here, newest first, once the first draft
        goes out.
      </EmptyScreen>
    </TabScreen>
  )
}
