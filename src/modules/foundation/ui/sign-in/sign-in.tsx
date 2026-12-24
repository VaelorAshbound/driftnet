import { useEffect, useState, useSyncExternalStore } from "react"
import { FingerSpot } from "../finger-spot"
import { focusField } from "../form"
import { signInFlow } from "./flow"
import { SignedOutFrame } from "./frame"
import { DeviceStep, OfferStep } from "./passkey-steps"
import { PasswordStep } from "./password-step"

/** Out here: the React Compiler takes no import() in a component. */
const loadLater = () => import("./later-steps")
const LATER = new Set<string>(["code", "backup", "forgot", "sent"])

/**
 * The sign-in screen (docs/design/screens.md §2): outside the app's frame,
 * one glass card on the wallpaper. A passkey, or the password and then the
 * code; a step takes the place of the one before at once, with the focus in
 * its field or on its title. What it does is flow.ts's.
 */
export function SignIn(how: Parameters<typeof signInFlow>[0]) {
  const [flow] = useState(() =>
    signInFlow({
      focused: () => document.activeElement?.id,
      loadLater,
      ...how,
    })
  )
  const state = useSyncExternalStore(flow.subscribe, flow.state, flow.state)
  const { step, focus, busy, Later } = state
  const { go, onSubmit, humanCheckIn, cancel } = flow
  const { askPasskey, addPasskey, notNow, onForgot } = flow
  const later = LATER.has(step)
  const waiting = step === "device" || step === "adding"
  useEffect(() => flow.watch(window), [flow])
  useEffect(() => focusField(focus, document), [focus])

  return (
    <SignedOutFrame
      back={later ? () => go("password") : undefined}
      after={waiting ? <FingerSpot /> : null}
    >
      {step === "password" ? (
        <PasswordStep
          {...{ state, onSubmit, humanCheckIn, askPasskey, onForgot }}
        />
      ) : null}
      {waiting ? <DeviceStep key={step} {...{ step, busy, cancel }} /> : null}
      {step === "offer" ? (
        <OfferStep {...{ state, addPasskey, notNow }} />
      ) : null}
      {later && Later ? (
        <Later {...{ state, onSubmit, humanCheckIn, go }} />
      ) : null}
    </SignedOutFrame>
  )
}
