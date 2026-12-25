import { PlaceIcon } from "#/components/shell/place-icon"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { CardContent } from "#/components/ui/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import type { SignedInDevice } from "../../contract"
import { AccountCard, Waiting, WhatCame } from "./account-card"
import type { AccountPage, AccountState } from "./account-page"
import {
  DEVICES_TITLE,
  devicesActions,
  HERE,
  lastActive,
  OTHERS,
} from "./devices"
import { OFFLINE_WHY } from "./passkeys-flow"

/** Where you are signed in (docs/design/screens.md §3). */
export function DevicesCard({
  page,
  state,
}: {
  page: AccountPage
  state: AccountState
}) {
  const [actions] = useState(() => devicesActions(page))
  const { devices, at, busy, gone, offline, said } = state
  const off = offline || busy !== null
  const others = devices?.filter((one) => !one.isCurrent) ?? []
  // Nothing below the list: then no room for it either, only its place.
  const quiet = others.length === 1 && !offline && said?.card !== "devices"
  return (
    <AccountCard
      id={DEVICES_TITLE}
      title="Signed-in devices"
      hint="A device that isn’t used for a week is signed out by itself."
    >
      {devices ? (
        // No bullets by an empty one: for Safari, "none" ends the list.
        <ul className={cn("list-[''] divide-y border-t", !quiet && "border-b")}>
          {devices.map((device) => (
            <li key={device.sessionId}>
              <Device
                {...{ device, at, off, offline }}
                busy={busy === (device.isCurrent ? HERE : device.sessionId)}
                gone={gone.includes(device.sessionId)}
                signOut={
                  device.isCurrent ? actions.signOutHere : actions.onSignOut
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <Waiting />
      )}
      <CardContent className={quiet ? "sr-only" : "flex flex-col gap-4"}>
        {devices && others.length === 0 ? (
          <p>Only this device is signed in.</p>
        ) : null}
        <WhatCame card="devices" state={state} />
        {others.length > 1 ? (
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-fit"
            disabled={off}
            focusableWhenDisabled
            aria-describedby={offline ? OFFLINE_WHY : undefined}
            onClick={actions.signOutOthers}
          >
            {busy === OTHERS ? <Spinner aria-label="Signing out" /> : null}
            Sign out all other devices
          </Button>
        ) : null}
      </CardContent>
    </AccountCard>
  )
}

function Device({
  device: { sessionId, device, lastSeenAt, isCurrent },
  at,
  off,
  offline,
  busy,
  gone,
  signOut,
}: {
  device: SignedInDevice
  /** When the list came. */
  at: number
  /** Nothing can start now. */
  off: boolean
  offline: boolean
  busy: boolean
  /** It turned out to be signed out already. */
  gone: boolean
  signOut: (event: { currentTarget: { value: string } }) => void
}) {
  const active = lastActive(lastSeenAt, at)
  const seen = gone ? "Was already signed out" : active
  return (
    <Item className="flex-nowrap rounded-none">
      <ItemMedia variant="icon">
        <PlaceIcon of="/more/devices" aria-hidden="true" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="line-clamp-none wrap-anywhere">
          {device}
        </ItemTitle>
        <ItemDescription>{isCurrent ? "This device" : seen}</ItemDescription>
      </ItemContent>
      {gone ? null : (
        <ItemActions>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            // Two may have the same name.
            aria-label={
              isCurrent
                ? "Sign out this device"
                : `Sign out ${device}, ${active.toLowerCase()}`
            }
            disabled={off}
            focusableWhenDisabled
            aria-describedby={offline ? OFFLINE_WHY : undefined}
            value={sessionId}
            onClick={signOut}
          >
            {busy ? <Spinner aria-label="Signing out" /> : null}
            Sign out
          </Button>
        </ItemActions>
      )}
    </Item>
  )
}
