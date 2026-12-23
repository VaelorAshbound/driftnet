import { buttonVariants } from "#/components/ui/button"
import { Textarea } from "#/components/ui/textarea"
import type { PushState } from "./push-spike.ts"
import { TestPage } from "./test-page.tsx"

// DN-9: the view of /spike/push (src/routes/spike/push.tsx does the work).
// F20 (DN-23) replaces this page with signed-in subscribe.

type Props = {
  state: PushState
  /** Opened by tapping the spike notification (?from=push). */
  fromPush: boolean
  /** navigator.clipboard and navigator.share, where the browser has them. */
  canCopy: boolean
  canShare: boolean
  /** How the last Copy or Share went; empty when there is nothing to say. */
  sendStatus: string
  onEnable: () => void
  onCopy: () => void
  onShare: () => void
}

function Status({ state }: { state: PushState }) {
  switch (state.kind) {
    case "checking":
      return <p>Checking this browser…</p>
    case "unsupported":
      return (
        <p>
          This browser can't receive push here. Open Driftnet from its
          home-screen icon (the installed app), then come back to this page.
        </p>
      )
    case "waiting":
      return (
        <p>
          A new version of Driftnet is waiting. Give it 10 seconds, close
          Driftnet from your recent apps, open it again, then come back to this
          page.
        </p>
      )
    case "denied":
      return (
        <p>
          Notifications are blocked for Driftnet. Allow them in the app's site
          settings (Notifications), then reload this page.
        </p>
      )
    case "ready":
    case "working":
      return (
        <p>
          Turn on notifications for this phone. Nothing is stored: the page
          shows a subscription for you to send to the laptop.
        </p>
      )
    case "failed":
      return <p>Subscribing failed: {state.message}</p>
    case "subscribed":
      return (
        <p>
          Subscribed. Send this to the laptop, save it as
          private/push-subscription.json, then run pnpm push:spike.
        </p>
      )
  }
}

export function PushSpikeView(props: Props) {
  const { state } = props
  const canEnable =
    state.kind === "ready" ||
    state.kind === "working" ||
    state.kind === "failed"
  return (
    <TestPage>
      <h1>Push test</h1>
      {props.fromPush && (
        <p>You opened this from the notification: the tap works.</p>
      )}
      <Status state={state} />
      {canEnable && (
        <p>
          <button
            type="button"
            disabled={state.kind === "working"}
            className={buttonVariants()}
            onClick={props.onEnable}
          >
            {state.kind === "working" ? "Enabling…" : "Enable notifications"}
          </button>
        </p>
      )}
      {state.kind === "subscribed" && (
        <section aria-labelledby="push-subscription-heading">
          <h2 id="push-subscription-heading">Subscription</h2>
          <label htmlFor="push-subscription">Subscription (JSON)</label>
          <Textarea
            id="push-subscription"
            className="max-h-72"
            readOnly
            rows={10}
            value={state.json}
          />
          {/* The <output> (a status live region) is there before the click,
              so screen readers announce the text that appears in it. */}
          <p className="flex flex-wrap items-center gap-2">
            {props.canShare && (
              <button
                type="button"
                className={buttonVariants()}
                onClick={props.onShare}
              >
                Share subscription
              </button>
            )}
            {props.canCopy && (
              <button
                type="button"
                className={buttonVariants({ variant: "outline" })}
                onClick={props.onCopy}
              >
                Copy subscription
              </button>
            )}
            <output>{props.sendStatus}</output>
          </p>
        </section>
      )}
    </TestPage>
  )
}
