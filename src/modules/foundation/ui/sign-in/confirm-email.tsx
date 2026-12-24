import { useEffect } from "react"
import { buttonVariants } from "#/components/ui/button"
import { cn } from "#/lib/utils"
import type { EmailLinkResult } from "../../contract"
import { focusField } from "../form"
import { useAttempts } from "../use-attempts"
import { SignedOutFrame } from "./frame"
import { confirmFlow } from "./link-flows"
import { Submit, Title } from "./parts"
import { useLinkToken } from "./use-link-token"

type What = EmailLinkResult["result"]
const RESULTS: Record<What, { title: string; text: string }> = {
  "sent-to-new": {
    title: "One more step",
    text: "We sent a link to the new address. Open it there within 1 hour. Until then your email stays as it is.",
  },
  changed: {
    title: "Email changed",
    text: "From now on, sign in with your new email.",
  },
  expired: {
    title: "This link doesn’t work any more",
    text: "Each link works once, for 1 hour. If you already said yes, it counts: look for a mail at the new address, or sign in with it. To start again, open Driftnet and go to More, Sign-in and devices.",
  },
}

const isToken = (typed: string) => /^[0-9a-f]{64}$/.test(typed)

/** Where both links of a new email lead (DN-19). Nothing happens until the
 *  button is pressed: some mail programs open every link by themselves. */
export function ConfirmEmail() {
  const token = useLinkToken()
  const { flow, state } = useAttempts(confirmFlow)
  const { result } = state
  // Not known yet, or half a link: that much is clear without asking.
  const broken = token !== null && !isToken(token)
  const what = result?.token === token ? result?.result : undefined
  const shown = broken ? "expired" : what
  if (shown)
    return (
      <SignedOutFrame>
        <Result key={shown} what={shown} />
      </SignedOutFrame>
    )
  return (
    <SignedOutFrame>
      <Title describedBy="confirm-text">Change your email?</Title>
      <p id="confirm-text" className="text-body">
        Say yes only if you asked for this in Driftnet yourself.
      </p>
      <form method="post" onSubmit={flow.onSubmit}>
        <Submit state={state}>Yes, change it</Submit>
      </form>
    </SignedOutFrame>
  )
}

/** The focus goes to its title: the button that had it is gone. */
export function Result({ what }: { what: What }) {
  useEffect(() => focusField({ field: "sign-in-title" }, document), [])
  return (
    <>
      <Title describedBy="result-text">{RESULTS[what].title}</Title>
      <p id="result-text" className="text-body">
        {RESULTS[what].text}
      </p>
      <a
        href="/"
        className={cn(buttonVariants({ variant: "secondary" }), "w-full")}
      >
        Open Driftnet
      </a>
    </>
  )
}
