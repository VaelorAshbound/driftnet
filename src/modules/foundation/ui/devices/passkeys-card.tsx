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
import { Card, CardContent, CardHeader } from "#/components/ui/card"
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
import { signInFor } from "#/lib/sign-in-page"
import type { PasskeyRow } from "../../auth/passkey"
import { focusField } from "../form"
import {
  NAME,
  OFFLINE,
  passkeysFlow,
  renameButton,
  TITLE,
  type PasskeysFlow,
  type PasskeysState,
} from "./passkeys-flow"

// A tenth of the page's scripts: it comes once the list is here.
const PasskeysDialog = lazy(() => import("./passkeys-dialog"))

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
    <section aria-labelledby={TITLE}>
      <Card className="wrap-anywhere">
        <CardHeader>
          <h2 id={TITLE} tabIndex={-1} className="text-heading outline-none">
            Passkeys
          </h2>
          <p className="text-meta text-muted-foreground">
            Your fingerprint or screen lock signs you in. Each device keeps its
            own.
          </p>
        </CardHeader>
        <LoadingStatus>{loading ? "Loading passkeys" : ""}</LoadingStatus>
        {loading ? <Waiting /> : null}
        {passkeys ? <Rows {...{ passkeys, off, state, flow }} /> : null}
        <CardContent className="flex flex-col gap-4">
          {/* There before its words, or a screen reader misses them. */}
          <output className="block text-body empty:sr-only">
            {offline ? OFFLINE : said?.text}
          </output>
          {said?.again ? (
            <a
              href={signInFor("/more/devices")}
              className="text-body-strong text-brand underline underline-offset-4"
            >
              Sign in again
            </a>
          ) : null}
          {failed ? (
            <>
              <p role="alert">Your passkeys didn’t load.</p>
              <Button type="button" variant="secondary" onClick={flow.load}>
                Try again
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-fit"
              disabled={off || !passkeys}
              focusableWhenDisabled
              onClick={flow.add}
            >
              <PlusIcon aria-hidden="true" data-icon="inline-start" />
              Add a passkey on this device
            </Button>
          )}
        </CardContent>
      </Card>
      {passkeys ? (
        <Suspense>
          <PasskeysDialog {...{ state, flow }} />
        </Suspense>
      ) : null}
    </section>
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
        <Button type="submit" disabled={busy || offline} focusableWhenDisabled>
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
