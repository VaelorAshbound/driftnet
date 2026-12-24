import { ArrowLeftIcon } from "@phosphor-icons/react"
import { useEffect, useState, useSyncExternalStore } from "react"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { FingerSpot } from "../finger-spot"
import { focusField } from "../form"
import { CodeStep } from "./code-step"
import { signInFlow } from "./flow"
import { DeviceStep, OfferStep } from "./passkey-steps"
import { PasswordStep } from "./password-step"

/**
 * The sign-in screen (docs/design/screens.md §2): outside the app's frame,
 * one glass card on the wallpaper. A passkey, or the password and then the
 * code; a step takes the place of the one before at once, with the focus in
 * its field or on its title. What it does is flow.ts's.
 */
export function SignIn(how: Parameters<typeof signInFlow>[0]) {
  const [flow] = useState(() =>
    signInFlow({ focused: () => document.activeElement?.id, ...how })
  )
  const state = useSyncExternalStore(flow.subscribe, flow.state, flow.state)
  const { step, focus, busy } = state
  const { go, onSubmit, humanCheckIn, cancel } = flow
  const { askPasskey, addPasskey, notNow } = flow
  const waiting = step === "device" || step === "adding"
  useEffect(() => flow.watch(window), [flow])
  useEffect(() => focusField(focus, document), [focus])

  return (
    <main
      aria-labelledby="sign-in-title"
      // From the top, not the middle: a longer step or an error grows the card
      // downwards, and nothing above it moves. A short window has no room to
      // spare for that.
      className="flex justify-center [@media(min-height:40rem)]:pt-[16dvh]"
    >
      <Card className="w-full max-w-[400px] sm:[--card-spacing:--spacing(6)]">
        <CardContent className="flex flex-col gap-5">
          <div className="flex min-h-11 items-center">
            {step === "code" || step === "backup" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-3"
                onClick={() => go("password")}
              >
                <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                Back
              </Button>
            ) : (
              <p className="flex items-center gap-2.5 text-body-strong">
                <img src="/favicon.svg" alt="" width="36" height="36" />
                Driftnet
              </p>
            )}
          </div>
          {step === "password" ? (
            <PasswordStep {...{ state, onSubmit, humanCheckIn, askPasskey }} />
          ) : null}
          {step === "code" || step === "backup" ? (
            <CodeStep key={step} {...{ step, state, onSubmit, go }} />
          ) : null}
          {waiting ? (
            <DeviceStep key={step} {...{ step, busy, cancel }} />
          ) : null}
          {step === "offer" ? (
            <OfferStep {...{ state, addPasskey, notNow }} />
          ) : null}
        </CardContent>
      </Card>
      {waiting ? <FingerSpot /> : null}
    </main>
  )
}
