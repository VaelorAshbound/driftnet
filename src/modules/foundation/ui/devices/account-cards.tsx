import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { LoadingStatus } from "#/components/ui/skeleton"
import { focusField } from "../form"
import { accountPage } from "./account-page"
import { CONFIRM, DeviceDialog } from "./device-dialog"
import { CodesCard } from "./codes-card"
import { devicesActions, TRY_AGAIN } from "./devices"
import { DevicesCard } from "./devices-card"
import { EmailCard } from "./email-card"
import { PasswordCard } from "./password-card"

/** The cards of Sign-in and devices (docs/design/screens.md §3), but the
 *  passkeys' (`children`), which has its place among them. The page loads
 *  them after itself (.size-limit.mjs). */
export default function AccountCards({
  children,
  ...how
}: { children: ReactNode } & Parameters<typeof accountPage>[0]) {
  const [page] = useState(() => accountPage(how))
  const [{ tryAgain }] = useState(() => devicesActions(page))
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  const { account, failed, offline, confirming, focus } = state
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  return (
    <>
      <LoadingStatus>
        {account || failed ? "" : "Loading sign-in and devices"}
      </LoadingStatus>
      {failed ? (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <p role="alert">Your devices and sign-in details didn’t load.</p>
            <Button
              id={TRY_AGAIN}
              type="button"
              variant="secondary"
              onClick={tryAgain}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <DevicesCard {...{ page, state }} />
      )}
      {children}
      {failed ? null : (
        <>
          <PasswordCard {...{ page, state }} />
          <CodesCard {...{ page, state }} />
          <EmailCard {...{ page, state }} />
        </>
      )}
      <DeviceDialog
        open={confirming !== null}
        waiting
        {...CONFIRM}
        busy={confirming?.answered === true}
        offline={offline}
        onCancel={page.cancel}
        finalFocus={page.afterDialog}
      />
    </>
  )
}
