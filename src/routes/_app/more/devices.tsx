import { createFileRoute } from "@tanstack/react-router"
import { DevicesIcon } from "@phosphor-icons/react"
import { EmptyScreen, PageScreen, screenTitle } from "#/components/shell/screen"

export const Route = createFileRoute("/_app/more/devices")({
  head: () => screenTitle("Sign-in and devices"),
  component: SignInAndDevicesScreen,
})

function SignInAndDevicesScreen() {
  return (
    <PageScreen name="Sign-in and devices">
      <EmptyScreen icon={<DevicesIcon />} title="No sign-in yet">
        Your passkeys and password will be here, with every device you are
        signed in on.
      </EmptyScreen>
    </PageScreen>
  )
}
