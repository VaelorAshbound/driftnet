import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { VAPID_PUBLIC_KEY } from "#/lib/vapid"
import {
  type PushEnv,
  type PushState,
  enablePush,
  pushState,
} from "#/modules/foundation/ui/push-spike"
import { PushSpikeView } from "#/modules/foundation/ui/push-spike-view"

// DN-9: the push spike's page (ADR 0001). The spike notification deep-links
// here with ?from=push. "data-only": the page reads the browser's push state,
// so it renders in the browser only.
export const Route = createFileRoute("/spike/push")({
  ssr: "data-only",
  validateSearch: (search: Record<string, unknown>) => ({
    from: search.from === "push" ? ("push" as const) : undefined,
  }),
  head: () => ({ meta: [{ title: "Push test · Driftnet" }] }),
  component: PushPage,
})

function browserEnv(): PushEnv {
  return {
    supported:
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window,
    permission: () => Notification.permission,
    requestPermission: () => Notification.requestPermission(),
    // getRegistration, not ready: ready never settles without a worker
    // (the dev server registers none).
    registration: () => navigator.serviceWorker.getRegistration(),
  }
}

function PushPage() {
  const { from } = Route.useSearch()
  const [state, setState] = useState<PushState>({ kind: "checking" })
  const [copyMessage, setCopyMessage] = useState("")

  useEffect(() => {
    void pushState(browserEnv(), VAPID_PUBLIC_KEY).then(setState)
  }, [])

  const onEnable = () => {
    setState({ kind: "working" })
    void enablePush(browserEnv(), VAPID_PUBLIC_KEY).then(setState)
  }
  const json = state.kind === "subscribed" ? state.json : ""
  const onCopy = () => {
    void navigator.clipboard.writeText(json).then(
      () => setCopyMessage("Copied"),
      () => setCopyMessage("Copy failed: select the text and copy it")
    )
  }
  // Share sheet: send it to the laptop by any app. Closing the sheet
  // rejects with AbortError, which needs no message.
  const onShare = () => {
    void navigator
      .share({ title: "Driftnet push subscription", text: json })
      .then(
        () => setCopyMessage(""),
        (error: unknown) => {
          const closed = error instanceof Error && error.name === "AbortError"
          setCopyMessage(closed ? "" : "Share failed: use Copy instead")
        }
      )
  }

  return (
    <PushSpikeView
      state={state}
      fromPush={from === "push"}
      canCopy={Boolean(navigator.clipboard)}
      canShare={typeof navigator.share === "function"}
      copyMessage={copyMessage}
      onEnable={onEnable}
      onCopy={onCopy}
      onShare={onShare}
    />
  )
}
