// Notifications in the browser this page is open in (ADR 0001): whether it
// can get them, and the subscription our server sends to.
import { keyBytes, sameKey } from "../push-key"

type Subscription = {
  endpoint: string
  options: { applicationServerKey: ArrayBuffer | null }
  toJSON(): unknown
  unsubscribe(): Promise<boolean>
}
type Registration = {
  pushManager: {
    getSubscription(): Promise<Subscription | null>
    subscribe(options: {
      userVisibleOnly: true
      applicationServerKey: Uint8Array<ArrayBuffer>
    }): Promise<Subscription>
  }
}

/** The parts of `window` it uses (fakes in the tests). */
export type PushWindow = {
  navigator: {
    userAgent: string
    serviceWorker?: {
      ready: Promise<Registration>
      getRegistration(): Promise<Registration | undefined>
    }
  }
  PushManager?: unknown
  Notification?: {
    permission: NotificationPermission
    requestPermission(): Promise<NotificationPermission>
  }
}

export type Standing =
  | { kind: "unsupported" | "blocked" | "off" }
  /** It has one. Whether our server still sends to it is another matter. */
  | { kind: "subscribed"; endpoint: string }

/** A worker that isn't there after this long won't come: vp dev has none. */
const PATIENCE = 10_000

export type ThisBrowser = ReturnType<typeof thisBrowser>

export function thisBrowser(on: PushWindow, publicKey: string) {
  const { serviceWorker } = on.navigator
  const { Notification: notification } = on
  const key = keyBytes(publicKey)
  const isSupported = Boolean(serviceWorker && notification && on.PushManager)

  const current = async () => {
    const registration = await serviceWorker?.getRegistration()
    return registration?.pushManager.getSubscription()
  }

  return {
    async standing(): Promise<Standing> {
      if (!isSupported) return { kind: "unsupported" }
      if (notification?.permission === "denied") return { kind: "blocked" }
      const subscription = await current()
      if (!subscription || !sameKey(subscription, key)) return { kind: "off" }
      return { kind: "subscribed", endpoint: subscription.endpoint }
    },
    /** What to give our server, or why there is nothing. Call it in the tap
     *  itself: the browser asks the owner only then. `isDead`: the one it
     *  has gets nothing any more. */
    async turnOn(isDead: boolean) {
      if (!isSupported || !notification || !serviceWorker)
        return { kind: "unsupported" as const }
      const permission = await notification.requestPermission()
      if (permission === "denied") return { kind: "blocked" as const }
      if (permission !== "granted") return { kind: "off" as const }
      const late = new Promise<undefined>((resolve) => {
        setTimeout(() => resolve(undefined), PATIENCE)
      })
      const registration = await Promise.race([serviceWorker.ready, late])
      if (!registration) return { kind: "unsupported" as const }
      const { pushManager } = registration
      let subscription = await pushManager.getSubscription()
      if (subscription && (isDead || !sameKey(subscription, key))) {
        await subscription.unsubscribe()
        subscription = null
      }
      subscription ??= await pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      })
      return { kind: "subscribed" as const, subscription }
    },
    async turnOff() {
      await (await current())?.unsubscribe()
    },
  }
}
