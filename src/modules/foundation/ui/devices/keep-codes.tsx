import { useBlocker } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { Button } from "#/components/ui/button"
import { codesAtStake, leaveAfterAll } from "./account-forms"
import type { AccountPage, AccountState } from "./account-page"
import { unlessGoing } from "../leaving"
import { staysFor } from "../page-watch"
import { DeviceDialog } from "./device-dialog"

/** Your old codes are dead, and the new ones only on this page: leaving asks
 *  first. The browser asks in its own words when you close or reload it. */
export function KeepCodes({
  page,
  state,
}: {
  page: AccountPage
  state: AccountState
}) {
  const [stays] = useState(() => () => codesAtStake(page.state()))
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: stays,
    enableBeforeUnload: unlessGoing(stays),
    withResolver: true,
  })
  useEffect(() => staysFor(stays), [stays])
  useEffect(() => leaveAfterAll(state, proceed), [state, proceed])
  return (
    <DeviceDialog
      open={status === "blocked"}
      waiting={false}
      title="Leave without your new codes?"
      text="They are shown only here, and your old ones don’t work any more. Save them first, or you may not get in without your phone."
      no="Stay"
      busy={false}
      offline={false}
      onCancel={reset}
      finalFocus={page.afterDialog}
    >
      <Button type="button" variant="destructive" onClick={proceed}>
        Leave
      </Button>
    </DeviceDialog>
  )
}
