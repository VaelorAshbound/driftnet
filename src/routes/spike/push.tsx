import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { VAPID_PUBLIC_KEY } from "#/lib/vapid"
import {
  type PushEnv,
  type PushState,
  copySubscription,
  enablePush,
  pushState,
  shareSubscription,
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
    registration: workerRegistration,
  }
}

/**
 * The app's worker registration, once it has an active worker. `ready`, not
 * getRegistration(): on a first visit the worker may still be installing,
 * and subscribe() needs an active one. The dev server registers none
 * (src/routes/__root.tsx), where `ready` would never settle: no worker
 * there, and none after 10 s either (a failed install).
 */
function workerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!import.meta.env.PROD) return Promise.resolve(undefined)
  const timeout = new Promise<undefined>((resolve) => {
    setTimeout(() => resolve(undefined), 10_000)
  })
  return Promise.race([navigator.serviceWorker.ready, timeout])
}

function PushPage() {
  const { from } = Route.useSearch()
  const [state, setState] = useState<PushState>({ kind: "checking" })
  const [sendStatus, setSendStatus] = useState("")

  useEffect(() => {
    const look = () =>
      void pushState(browserEnv(), VAPID_PUBLIC_KEY).then((next) =>
        setState((now) =>
          now.kind === "checking" || now.kind === "waiting" ? next : now
        )
      )
    look()
    // The new version it waited for has taken over (DN-14, ADR 0002).
    const { serviceWorker } = navigator
    serviceWorker?.addEventListener("controllerchange", look)
    return () => serviceWorker?.removeEventListener("controllerchange", look)
  }, [])

  const onEnable = () => {
    document.querySelector<HTMLElement>("#push-status")?.focus()
    setState({ kind: "working" })
    void enablePush(browserEnv(), VAPID_PUBLIC_KEY).then(setState)
  }
  const json = state.kind === "subscribed" ? state.json : ""
  const onCopy = () => {
    void copySubscription(navigator.clipboard, json).then(setSendStatus)
  }
  const onShare = () => {
    void shareSubscription((data) => navigator.share(data), json).then(
      setSendStatus
    )
  }

  return (
    <PushSpikeView
      state={state}
      fromPush={from === "push"}
      canCopy={Boolean(navigator.clipboard)}
      canShare={typeof navigator.share === "function"}
      sendStatus={sendStatus}
      onEnable={onEnable}
      onCopy={onCopy}
      onShare={onShare}
    />
  )
}
