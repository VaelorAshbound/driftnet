// DN-9: what the /spike/push page does (ADR 0001, "The spike"). It turns on
// push for this browser and shows the subscription, for the owner to share
// to the laptop (pnpm push:spike). The subscription never goes to the
// server from here: the spike stores nothing. F20 (DN-23) replaces this
// page with signed-in subscribe.

export type PushState =
  | { kind: "checking" }
  /** No Push API, or no service worker (the dev server has none). */
  | { kind: "unsupported" }
  /** Notifications blocked: only the browser's settings can undo it. */
  | { kind: "denied" }
  /**
   * A newer worker is installed but the old one is still in charge (the
   * app stays open in recents): pushes would reach the old one.
   */
  | { kind: "waiting" }
  | { kind: "ready" }
  | { kind: "working" }
  | { kind: "subscribed"; json: string }
  | { kind: "failed"; message: string }

export type Subscription = {
  options: { applicationServerKey: ArrayBuffer | null }
  toJSON(): unknown
  unsubscribe(): Promise<boolean>
}

type Registration = {
  installing: unknown
  waiting: unknown
  active: unknown
  pushManager: {
    getSubscription(): Promise<Subscription | null>
    subscribe(options: {
      userVisibleOnly: true
      applicationServerKey: Uint8Array<ArrayBuffer>
    }): Promise<Subscription>
  }
}

/** The browser, as far as this page needs it (src/routes/spike/push.tsx). */
export type PushEnv = {
  supported: boolean
  permission(): NotificationPermission
  requestPermission(): Promise<NotificationPermission>
  registration(): Promise<Registration | undefined>
}

/** A base64url key as the bytes PushManager.subscribe() takes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64url.replaceAll("-", "+").replaceAll("_", "/"))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

function sameKey(subscription: Subscription, key: Uint8Array): boolean {
  const own = subscription.options.applicationServerKey
  if (!own) return false
  const bytes = new Uint8Array(own)
  return bytes.length === key.length && bytes.every((b, i) => b === key[i])
}

function subscribed(subscription: Subscription): PushState {
  return {
    kind: "subscribed",
    json: JSON.stringify(subscription.toJSON(), null, 2),
  }
}

function failed(error: unknown): PushState {
  const message =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return { kind: "failed", message }
}

/** Where this browser stands, on load. Asks nothing of the owner. */
export async function pushState(env: PushEnv, key: string): Promise<PushState> {
  if (!env.supported) return { kind: "unsupported" }
  try {
    const registration = await env.registration()
    if (!registration) return { kind: "unsupported" }
    // A newer worker installing or installed while the old one (no push
    // listener) is in charge: a push now would reach the old one.
    if (
      registration.waiting ||
      (registration.installing && registration.active)
    )
      return { kind: "waiting" }
    if (env.permission() === "denied") return { kind: "denied" }
    const current = await registration.pushManager.getSubscription()
    return current && sameKey(current, keyBytes(key))
      ? subscribed(current)
      : { kind: "ready" }
  } catch (error) {
    return failed(error)
  }
}

/**
 * The Enable button: asks for permission first (Firefox shows the prompt
 * only when asked inside the tap, before anything is awaited), then
 * subscribes with our VAPID key. A subscription made with another key
 * can't receive our messages, so it is replaced.
 */
export async function enablePush(
  env: PushEnv,
  key: string
): Promise<PushState> {
  try {
    // Both start now, the prompt first; Promise.all catches either failing.
    const [permission, registration] = await Promise.all([
      env.requestPermission(),
      env.registration(),
    ])
    if (!registration) return { kind: "unsupported" }
    if (permission === "denied") return { kind: "denied" }
    if (permission !== "granted") return { kind: "ready" }
    const applicationServerKey = keyBytes(key)
    const current = await registration.pushManager.getSubscription()
    if (current && sameKey(current, applicationServerKey))
      return subscribed(current)
    await current?.unsubscribe()
    return subscribed(
      await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      })
    )
  } catch (error) {
    return failed(error)
  }
}

/** Copy: puts the JSON on the clipboard. Returns the status line to show. */
export async function copySubscription(
  clipboard: { writeText(text: string): Promise<void> },
  json: string
): Promise<string> {
  try {
    await clipboard.writeText(json)
    return "Copied"
  } catch {
    return "Copy failed: select the text and copy it"
  }
}

/**
 * Share: the share sheet, to send the JSON to the laptop by any app.
 * Closing the sheet rejects with AbortError, which needs no message.
 */
export async function shareSubscription(
  share: (data: ShareData) => Promise<void>,
  json: string
): Promise<string> {
  try {
    await share({ title: "Driftnet push subscription", text: json })
    return ""
  } catch (error) {
    const closed = error instanceof Error && error.name === "AbortError"
    return closed ? "" : "Share failed: use Copy instead"
  }
}
