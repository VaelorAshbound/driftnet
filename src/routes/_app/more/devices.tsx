import { createFileRoute } from "@tanstack/react-router"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { PasskeysCard } from "#/modules/foundation/ui/devices/passkeys-card"

export const Route = createFileRoute("/_app/more/devices")({
  head: () => screenTitle("Sign-in and devices"),
  component: SignInAndDevicesScreen,
})

/** Its other cards (devices, password, codes, email) come with DN-19. */
function SignInAndDevicesScreen() {
  return (
    <PageScreen name="Sign-in and devices">
      <PasskeysCard />
    </PageScreen>
  )
}
