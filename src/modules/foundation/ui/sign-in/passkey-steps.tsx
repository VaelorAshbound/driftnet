import { FingerprintIcon } from "@phosphor-icons/react"
import { useHydrated } from "@tanstack/react-router"
import { Button } from "#/components/ui/button"
import { FingerInCard } from "../finger-spot"
import type { SignInFlow, SignInState } from "./flow"
import { noteFor, passkeyNote } from "./notes"
import { InTheWay, Notice, Title } from "./parts"

/** The first and biggest way in, on the first screen (DN-18). */
export function PasskeyButton({
  state,
  askPasskey,
}: { state: SignInState } & Pick<SignInFlow, "askPasskey">) {
  const hydrated = useHydrated()
  const { busy, offline, minutes, last, passkeyTrouble } = state
  // Turnstile's question is for the password only.
  const off = offline || minutes > 0
  return (
    <div className="flex flex-col gap-2">
      <Button
        id="passkey"
        type="button"
        className="w-full"
        disabled={!hydrated || busy || off}
        focusableWhenDisabled={hydrated}
        aria-describedby={off ? "sign-in-note" : "passkey-hint"}
        onClick={askPasskey}
      >
        <FingerprintIcon aria-hidden="true" data-icon="inline-start" />
        Sign in with your passkey
      </Button>
      {passkeyTrouble ? (
        <InTheWay id="passkey-hint" {...passkeyNote(passkeyTrouble)} />
      ) : (
        <p
          id="passkey-hint"
          className="text-center text-meta text-muted-foreground"
        >
          {last === "passkey"
            ? "Last signed in with your passkey."
            : "With your fingerprint, face or screen lock."}
        </p>
      )}
    </div>
  )
}

const WAITING = {
  device: {
    text: "Use your fingerprint or screen lock in the prompt that just opened.",
    after: "Signing in…",
  },
  adding: {
    text: "Follow your device’s prompt to save a passkey for Driftnet.",
    after: "Saving your passkey…",
  },
}

/** The browser's own prompt is open: what it wants, and a way out. */
export function DeviceStep({
  step,
  busy,
  cancel,
}: { step: keyof typeof WAITING; busy: boolean } & Pick<SignInFlow, "cancel">) {
  const { text, after } = WAITING[step]
  return (
    <>
      <Title describedBy="device-text">Check your device</Title>
      <FingerInCard />
      <output className="text-body">
        <span id="device-text">{busy ? after : text}</span>
      </output>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={busy}
        focusableWhenDisabled
        onClick={cancel}
      >
        Cancel
      </Button>
    </>
  )
}

/** After the password, on a device that could have a passkey: you are signed
 *  in already, so both ways lead into the app. */
export function OfferStep({
  state,
  addPasskey,
  notNow,
}: { state: SignInState } & Pick<SignInFlow, "addPasskey" | "notNow">) {
  const { offline } = state
  const note = noteFor(state)
  return (
    <>
      <Title describedBy={note ? "sign-in-note" : "offer-text"}>
        Use your fingerprint next time?
      </Title>
      <p id="offer-text" className="text-body">
        Add a passkey on this device and you won’t need your password or a code
        here again.
      </p>
      <div className="flex flex-col">
        <Notice state={state} />
        <Button
          type="button"
          className="mb-3 w-full"
          disabled={offline}
          focusableWhenDisabled
          aria-describedby={note ? "sign-in-note" : undefined}
          onClick={addPasskey}
        >
          <FingerprintIcon aria-hidden="true" data-icon="inline-start" />
          Add a passkey
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={notNow}
        >
          Not now
        </Button>
      </div>
    </>
  )
}
