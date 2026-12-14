import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import type { PushState } from "./push-spike.ts"
import { PushSpikeView } from "./push-spike-view.tsx"

// DN-9: the /spike/push page's view. Each state says what to do next; the
// subscription JSON is what the owner copies or shares to the laptop.

function html(
  state: PushState,
  props: {
    fromPush?: boolean
    status?: string
    canCopy?: boolean
    canShare?: boolean
  } = {}
) {
  return renderToString(
    <PushSpikeView
      state={state}
      fromPush={props.fromPush ?? false}
      canCopy={props.canCopy ?? true}
      canShare={props.canShare ?? true}
      sendStatus={props.status ?? ""}
      onEnable={() => undefined}
      onCopy={() => undefined}
      onShare={() => undefined}
    />
  )
}

describe("PushSpikeView", () => {
  test("ready: one Enable button", () => {
    const page = html({ kind: "ready" })
    expect(page).toContain("<h1>Push test</h1>")
    expect(page).toMatch(
      /<button type="button"[^>]*>Enable notifications<\/button>/
    )
  })

  test("working: the button is disabled and says so", () => {
    expect(html({ kind: "working" })).toMatch(
      /<button type="button" disabled=""[^>]*>Enabling…<\/button>/
    )
  })

  test("checking shows no button yet", () => {
    expect(html({ kind: "checking" })).not.toContain("<button")
  })

  test("unsupported says to open the installed app, no button", () => {
    const page = html({ kind: "unsupported" })
    expect(page).toContain("Open Driftnet from its home-screen icon")
    expect(page).not.toContain("<button")
  })

  test("denied points to the browser's site settings, no button", () => {
    const page = html({ kind: "denied" })
    expect(page).toContain("Notifications are blocked")
    expect(page).not.toContain("<button")
  })

  test("failed shows the error and lets the owner try again", () => {
    const page = html({ kind: "failed", message: "AbortError: no FCM" })
    expect(page).toContain("AbortError: no FCM")
    expect(page).toContain("Enable notifications</button>")
  })

  test("subscribed shows the JSON with Copy and Share", () => {
    const page = html({ kind: "subscribed", json: '{"endpoint":"x"}' })
    expect(page).toContain("{&quot;endpoint&quot;:&quot;x&quot;}")
    expect(page).toContain("Copy subscription</button>")
    expect(page).toContain("Share subscription</button>")
    expect(page).toContain("<output>")
  })

  test("the copy result is announced in the status region", () => {
    expect(
      html({ kind: "subscribed", json: "{}" }, { status: "Copied" })
    ).toContain("<output>Copied</output>")
  })

  test("opened from a notification: says the tap worked", () => {
    const page = html({ kind: "checking" }, { fromPush: true })
    expect(page).toContain("You opened this from the notification")
  })

  test("opened directly: no such message", () => {
    expect(html({ kind: "checking" })).not.toContain("from the notification")
  })

  test("waiting: says to close and reopen the app, no button", () => {
    const page = html({ kind: "waiting" })
    expect(page).toContain("A new version of Driftnet is waiting")
    // It may still be downloading: closing at once could stop it.
    expect(page).toContain("Give it 10 seconds")
    expect(page).not.toContain("<button")
  })

  // Desktop Chrome on Linux has no share sheet; an insecure page has no
  // clipboard. A button that can only fail is not shown.
  test("Share and Copy show only where the browser has them", () => {
    const json = { kind: "subscribed", json: "{}" } as const
    const neither = html(json, { canCopy: false, canShare: false })
    expect(neither).not.toContain("Share subscription")
    expect(neither).not.toContain("Copy subscription")
    const copyOnly = html(json, { canShare: false })
    expect(copyOnly).toContain("Copy subscription</button>")
    expect(copyOnly).not.toContain("Share subscription")
  })
})
