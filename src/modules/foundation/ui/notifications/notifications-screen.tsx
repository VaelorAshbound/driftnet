// The Notifications screen (docs/design/screens.md §3). What it does is
// notifications-page.ts's.
import { BellRingingIcon } from "@phosphor-icons/react"
import { PlaceIcon } from "#/components/shell/place-icon"
import { Link } from "@tanstack/react-router"
import { useEffect, useState, useSyncExternalStore } from "react"
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "#/components/ui/field"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item"
import { LoadingStatus } from "#/components/ui/skeleton"
import { Spinner } from "#/components/ui/spinner"
import { Switch } from "#/components/ui/switch"
import type { PushView } from "../../contract"
import { AccountCard, Waiting } from "../devices/account-card"
import { OFFLINE, OFFLINE_WHY } from "../devices/passkeys-flow"
import { DidNotLoad } from "../did-not-load"
import { focusField } from "../form"
import {
  HERE,
  hereOf,
  type NotificationsPage,
  notificationsPage,
  type NotificationsState,
  OTHERS,
  othersOf,
  removeId,
  TRY_AGAIN,
  undoId,
} from "./notifications-page"
import { KINDS, quietLine } from "./words"

type Parts = { page: NotificationsPage; state: NotificationsState }

export default function NotificationsScreen({
  page: given,
}: {
  page?: NotificationsPage
}) {
  const [page] = useState(() => given ?? notificationsPage())
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  const { view, failed, focus } = state
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  return (
    <>
      <LoadingStatus>
        {view ? "Notifications loaded." : failed ? "" : "Loading notifications"}
      </LoadingStatus>
      {failed ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-4">
            <DidNotLoad
              what="Notifications"
              id={TRY_AGAIN}
              onAgain={page.on.tryAgain}
            />
          </CardContent>
        </Card>
      ) : null}
      {view || failed ? null : (
        <Card>
          <Waiting />
        </Card>
      )}
      {view ? (
        <>
          <ThisDevice {...{ page, state }} />
          <WhatToSend {...{ page, state }} />
          <QuietHours view={view} />
          <OtherDevices {...{ page, state }} />
        </>
      ) : null}
    </>
  )
}

/** There before its words, or a screen reader misses them. */
const Said = ({
  card,
  state: { said },
}: {
  card: "here" | "kinds" | "others"
  state: NotificationsState
}) => (
  <output className="block text-body empty:sr-only">
    {said?.card === card ? [said.text, said.now].join(" ").trim() : ""}
  </output>
)

/** The way back, by what the browser said. */
export function HowTo({ here }: { here: ReturnType<typeof hereOf> }) {
  if (here === "unsupported")
    return (
      <p>
        This browser can’t get notifications here. Install Driftnet first: open
        the browser menu and choose Install app.
      </p>
    )
  if (here === "blocked")
    return (
      <>
        <p>Notifications from Driftnet are blocked on this device.</p>
        <p>
          In the installed app: hold its icon on the home screen, then App info
          and Notifications.
        </p>
        <p>In a browser tab: the icon beside the address, then Permissions.</p>
        <p>Allow them, then come back here.</p>
      </>
    )
  if (here === "stopped")
    return (
      <Alert variant="destructive">
        <BellRingingIcon aria-hidden="true" />
        <AlertTitle>This device stopped getting notifications</AlertTitle>
        <AlertDescription>Turn them on again.</AlertDescription>
      </Alert>
    )
  if (here === "on") return <p>Notifications are on.</p>
  return (
    <p>
      New replies, drafts to approve, payments and failed jobs, as they happen.
      Your browser asks you once.
    </p>
  )
}

export function ThisDevice({ page, state }: Parts) {
  const here = hereOf(state)
  const { busy, offline } = state
  const props = {
    type: "button" as const,
    disabled: busy || offline,
    focusableWhenDisabled: true,
    "aria-describedby": offline ? OFFLINE_WHY : undefined,
    className: "w-full sm:w-fit",
  }
  const spinner = busy ? (
    <Spinner aria-hidden="true" data-icon="inline-start" />
  ) : null
  return (
    <AccountCard
      id={HERE}
      title="This device"
      hint="Each device gets its own, also while Driftnet is closed."
    >
      <CardContent className="flex flex-col gap-4">
        <HowTo here={here} />
        <Said card="here" state={state} />
        {offline ? <p id={OFFLINE_WHY}>{OFFLINE}</p> : null}
        {here === "off" || here === "stopped" ? (
          <Button {...props} onClick={page.on.turnOn}>
            {spinner}
            Turn on notifications
          </Button>
        ) : null}
        {here === "on" ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button {...props} variant="secondary" onClick={page.on.test}>
              {spinner ?? (
                <PlaceIcon
                  of="/approve"
                  aria-hidden="true"
                  data-icon="inline-start"
                />
              )}
              Send a test
            </Button>
            <Button {...props} variant="ghost" onClick={page.on.turnOff}>
              Turn off here
            </Button>
          </div>
        ) : null}
      </CardContent>
    </AccountCard>
  )
}

const KINDS_TITLE = "notifications-kinds"

export function WhatToSend({ page, state }: Parts) {
  const { offline, busy } = state
  return (
    <AccountCard
      id={KINDS_TITLE}
      title="What to send"
      hint="For all your devices. A change is saved at once."
    >
      <CardContent className="flex flex-col gap-5">
        {KINDS.map(({ kind, title, hint }) => (
          <Field key={kind} orientation="horizontal" className="flex-wrap">
            <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1">
              <FieldLabel htmlFor={`kind-${kind}`}>{title}</FieldLabel>
              <FieldDescription id={`kind-${kind}-hint`}>
                {hint}
              </FieldDescription>
            </div>
            <Switch
              id={`kind-${kind}`}
              name={kind}
              aria-describedby={`kind-${kind}-hint${offline ? ` ${OFFLINE_WHY}` : ""}`}
              checked={!state.mutedKinds.includes(kind)}
              // Off for a moment isn't shown: all of them would flicker.
              className={offline ? undefined : "aria-disabled:opacity-100"}
              // Not `disabled`, which would lose the focus: `flip` refuses.
              aria-disabled={offline || busy}
              onChange={page.on.flip}
            />
          </Field>
        ))}
        <Said card="kinds" state={state} />
      </CardContent>
    </AccountCard>
  )
}

export const QuietHours = ({ view }: { view: PushView }) => (
  <AccountCard
    id="notifications-quiet"
    title="Quiet hours"
    hint="Failed jobs and payments still come through."
  >
    <CardContent className="flex flex-col items-start gap-4">
      <p>{quietLine(view)}</p>
      <Link
        to="/more/settings/$section"
        params={{ section: "schedule" }}
        className="text-body-strong text-brand underline underline-offset-4"
      >
        {view.quietHours ? "Change quiet hours" : "Set quiet hours"}
      </Link>
    </CardContent>
  </AccountCard>
)

const day = (at: Date) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(at)

export function OtherDevices({ page, state }: Parts) {
  const devices = othersOf(state)
  if (devices.length === 0) return null
  const props = {
    type: "button" as const,
    variant: "ghost" as const,
    disabled: state.busy || state.offline,
    focusableWhenDisabled: true,
    "aria-describedby": state.offline ? OFFLINE_WHY : undefined,
  }
  return (
    <AccountCard
      id={OTHERS}
      title="Other devices"
      hint="They get the same notifications."
    >
      {/* No bullets by an empty one: for Safari, "none" ends the list. */}
      <ul className="list-[''] divide-y border-t">
        {devices.map(({ id, label, createdAt, isRemoved }) => (
          <li key={id}>
            <Item className="rounded-none">
              <ItemMedia variant="icon">
                <PlaceIcon of="/more/devices" aria-hidden="true" />
              </ItemMedia>
              {/* With large text the button goes below. */}
              <ItemContent className="min-w-0 basis-24">
                <ItemTitle className="line-clamp-none wrap-anywhere">
                  {label}
                </ItemTitle>
                <ItemDescription>
                  {isRemoved ? "Removed" : `Since ${day(createdAt)}`}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                {isRemoved ? (
                  <Button
                    {...props}
                    id={undoId(id)}
                    value={id}
                    aria-label={`Undo: ${label}, since ${day(createdAt)}`}
                    onClick={page.on.undo}
                  >
                    Undo
                  </Button>
                ) : (
                  <Button
                    {...props}
                    id={removeId(id)}
                    value={id}
                    // Two may have the same name.
                    aria-label={`Remove ${label}, since ${day(createdAt)}`}
                    onClick={page.on.remove}
                  >
                    Remove
                  </Button>
                )}
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
      {/* No strip below the list while there is nothing to say. */}
      <CardContent className="has-[output:empty]:sr-only">
        <Said card="others" state={state} />
      </CardContent>
    </AccountCard>
  )
}
