import {
  FingerprintIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react"
import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react"
import { Button } from "#/components/ui/button"
import { CardContent } from "#/components/ui/card"
import { Field, FieldError, FieldLabel } from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item"
import { LoadingStatus, Skeleton } from "#/components/ui/skeleton"
import { Spinner } from "#/components/ui/spinner"
import type { PasskeyRow } from "../../auth/passkey"
import { DidNotLoad } from "../did-not-load"
import { focusField } from "../form"
import { AccountCard, Outcome } from "./account-card"
import { OFFLINE } from "../connection"
import {
  NAME,
  passkeysFlow,
  renameButton,
  TITLE,
  type PasskeysFlow,
  type PasskeysState,
} from "./passkeys-flow"

// A tenth of the page's scripts: it comes once the list is here.
const PasskeysDialog = lazy(() => import("./passkeys-dialog"))

/** This card says itself why nothing can start: the devices' may be missing. */
const WHY = "passkeys-came"

/** The owner's passkeys (docs/design/screens.md §3). What it does is
 *  passkeys-flow.ts's. */
export function PasskeysCard(how: Parameters<typeof passkeysFlow>[0]) {
  const [flow] = useState(() => passkeysFlow(how))
  const state = useSyncExternalStore(flow.subscribe, flow.state, flow.state)
  const { passkeys, failed, offline, busy, open, said, focus } = state
  useEffect(() => flow.watch(window), [flow])
  useEffect(() => focusField(focus, document), [focus])
  const loading = !passkeys && !failed
  const off = offline || busy || open

  return (
    <AccountCard
      id={TITLE}
      title="Passkeys"
      hint="Your fingerprint or screen lock signs you in. Each device keeps its own."
    >
      <LoadingStatus>{loading ? "Loading passkeys" : ""}</LoadingStatus>
      {loading ? <Waiting /> : null}
      {passkeys ? <Rows {...{ passkeys, off, state, flow }} /> : null}
      <CardContent className="flex flex-col gap-4">
        <Outcome
          id={WHY}
          text={offline ? OFFLINE : said?.text}
          again={said?.again}
        />
        {failed ? (
          <DidNotLoad what="Your passkeys" onAgain={flow.load} />
        ) : (
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-fit"
            disabled={off || !passkeys}
            focusableWhenDisabled
            aria-describedby={offline ? WHY : undefined}
            onClick={flow.add}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            Add a passkey on this device
          </Button>
        )}
      </CardContent>
      {passkeys ? (
        <Suspense>
          <PasskeysDialog {...{ state, flow }} />
        </Suspense>
      ) : null}
    </AccountCard>
  )
}

/** Where the rows will be. */
const Waiting = () => (
  <div className="flex items-center gap-3 border-y px-(--card-spacing) py-4">
    <Skeleton className="size-6" />
    <div className="flex flex-1 flex-col gap-2">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-28" />
    </div>
  </div>
)

const added = (at: string) =>
  `Added ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(at))}`

export function Rows({
  passkeys,
  off,
  state,
  flow,
}: {
  passkeys: PasskeyRow[]
  /** Nothing can start now. */
  off: boolean
  state: PasskeysState
  flow: PasskeysFlow
}) {
  if (passkeys.length === 0)
    return (
      <CardContent>
        <p>No passkeys. You sign in with your password and a code.</p>
      </CardContent>
    )
  return (
    // No bullets by an empty one: for Safari, "none" ends the list.
    <ul className="list-[''] divide-y border-y">
      {passkeys.map((passkey) => (
        <li key={passkey.id}>
          {state.renaming === passkey.id ? (
            <Rename {...{ passkey, state, flow }} />
          ) : (
            <Item className="flex-nowrap rounded-none">
              <ItemMedia variant="icon">
                <FingerprintIcon aria-hidden="true" />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="line-clamp-none wrap-anywhere">
                  {passkey.name}
                </ItemTitle>
                <ItemDescription>{added(passkey.createdAt)}</ItemDescription>
              </ItemContent>
              <ItemActions className="gap-0">
                <Button
                  id={renameButton(passkey.id)}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Rename ${passkey.name}`}
                  disabled={off}
                  focusableWhenDisabled
                  aria-describedby={state.offline ? WHY : undefined}
                  value={passkey.id}
                  onClick={flow.onStartRename}
                >
                  <PencilSimpleIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${passkey.name}`}
                  disabled={off}
                  focusableWhenDisabled
                  aria-describedby={state.offline ? WHY : undefined}
                  value={passkey.id}
                  onClick={flow.onAskToRemove}
                >
                  <TrashIcon />
                </Button>
              </ItemActions>
            </Item>
          )}
        </li>
      ))}
    </ul>
  )
}

function Rename({
  passkey,
  state,
  flow,
}: {
  passkey: PasskeyRow
  state: PasskeysState
  flow: PasskeysFlow
}) {
  const { busy, offline, nameProblem } = state
  return (
    <form
      noValidate
      className="flex flex-col gap-4 p-4"
      onSubmit={flow.onRename}
    >
      <Field>
        <FieldLabel htmlFor={NAME}>Passkey name</FieldLabel>
        <Input
          id={NAME}
          name="name"
          defaultValue={passkey.name}
          maxLength={60}
          autoComplete="off"
          aria-invalid={nameProblem !== null}
          aria-describedby={nameProblem ? "passkey-name-error" : undefined}
          onKeyDown={flow.onNameKey}
        />
        <FieldError id="passkey-name-error">{nameProblem}</FieldError>
      </Field>
      <div className="flex gap-3">
        <Button
          type="submit"
          disabled={busy || offline}
          focusableWhenDisabled
          aria-describedby={offline ? WHY : undefined}
        >
          {busy ? <Spinner aria-label="Saving" /> : null}
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={flow.stopRename}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
