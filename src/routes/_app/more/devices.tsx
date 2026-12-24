import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import { Card } from "#/components/ui/card"
import { Waiting } from "#/modules/foundation/ui/devices/account-card"
import { PasskeysCard } from "#/modules/foundation/ui/devices/passkeys-card"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const AccountCards = lazy(
  () => import("#/modules/foundation/ui/devices/account-cards")
)

export const Route = createFileRoute("/_app/more/devices")({
  head: () => screenTitle("Sign-in and devices"),
  component: SignInAndDevicesScreen,
})

function SignInAndDevicesScreen() {
  return (
    <PageScreen name="Sign-in and devices">
      <Suspense
        fallback={
          <Card>
            <Waiting />
          </Card>
        }
      >
        <AccountCards>
          <PasskeysCard />
        </AccountCards>
      </Suspense>
    </PageScreen>
  )
}
