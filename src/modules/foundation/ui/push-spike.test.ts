import { describe, expect, test, vi } from "vite-plus/test"
import { VAPID_PUBLIC_KEY } from "#/lib/vapid"
import {
  type PushEnv,
  type Subscription,
  copySubscription,
  enablePush,
  keyBytes,
  pushState,
  shareSubscription,
} from "./push-spike.ts"

// DN-9: the /spike/push page's logic (ADR 0001). The browser's objects are
// faked: what matters is what the page asks of them and what it shows.

const KEY = VAPID_PUBLIC_KEY
const JSON_OUT = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc",
  expirationTime: null,
  keys: { p256dh: "p", auth: "a" },
}

function subscription(key: string = KEY): Subscription & {
  unsubscribe: ReturnType<typeof vi.fn<() => Promise<boolean>>>
} {
  return {
    options: { applicationServerKey: keyBytes(key).buffer },
    toJSON: () => JSON_OUT,
    unsubscribe: vi.fn<() => Promise<boolean>>(async () => true),
  }
}

function env(
  options: {
    permission?: NotificationPermission
    answer?: NotificationPermission
    worker?: boolean
    existing?: Subscription | null
    subscribe?: () => Promise<Subscription>
    /** A newer worker installed but not yet in charge. */
    waiting?: boolean
    /** A newer worker still downloading, the old one in charge. */
    installing?: boolean
    /** What the browser throws on any service worker call. */
    broken?: Error
  } = {}
) {
  const subscribe = vi.fn<() => Promise<Subscription>>(
    options.subscribe ?? (async () => subscription())
  )
  const requestPermission = vi.fn<() => Promise<NotificationPermission>>(
    async () => options.answer ?? "granted"
  )
  const registration = vi.fn<PushEnv["registration"]>(async () => {
    if (options.broken) throw options.broken
    return options.worker === false
      ? undefined
      : {
          waiting: options.waiting ? {} : null,
          installing: options.installing ? {} : null,
          active: {},
          pushManager: {
            getSubscription: async () => options.existing ?? null,
            subscribe,
          },
        }
  })
  const pushEnv: PushEnv = {
    supported: true,
    permission: () => options.permission ?? "default",
    requestPermission,
    registration,
  }
  return { pushEnv, subscribe, requestPermission, registration }
}

describe("keyBytes", () => {
  test("decodes the VAPID public key to its 65-byte point", () => {
    const bytes = keyBytes(KEY)
    expect(bytes).toHaveLength(65)
    expect(bytes[0]).toBe(4)
  })
})

describe("pushState", () => {
  test("a browser without push is unsupported", async () => {
    const { pushEnv } = env()
    expect(await pushState({ ...pushEnv, supported: false }, KEY)).toEqual({
      kind: "unsupported",
    })
  })

  test("no service worker (a dev server) is unsupported too", async () => {
    const { pushEnv } = env({ worker: false })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "unsupported" })
  })

  test("blocked notifications are denied", async () => {
    const { pushEnv } = env({ permission: "denied" })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "denied" })
  })

  test("not subscribed yet is ready", async () => {
    const { pushEnv } = env()
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "ready" })
  })

  test("an existing subscription to our key is shown", async () => {
    const { pushEnv } = env({ permission: "granted", existing: subscription() })
    expect(await pushState(pushEnv, KEY)).toEqual({
      kind: "subscribed",
      json: JSON.stringify(JSON_OUT, null, 2),
    })
  })

  test("a subscription to another key counts as none", async () => {
    const { pushEnv } = env({
      permission: "granted",
      existing: subscription("BAAA" + KEY.slice(4)),
    })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "ready" })
  })
})

describe("pushState: keys that only look like ours", () => {
  test("a key that is only the start of ours counts as none", async () => {
    const existing = subscription()
    existing.options.applicationServerKey = keyBytes(KEY).slice(0, 33).buffer
    const { pushEnv } = env({ permission: "granted", existing })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "ready" })
  })

  test("a subscription with no key counts as none", async () => {
    const existing = subscription()
    existing.options.applicationServerKey = null
    const { pushEnv } = env({ permission: "granted", existing })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "ready" })
  })
})

describe("enablePush", () => {
  test("asks for permission, subscribes with our key and shows the JSON", async () => {
    const { pushEnv, subscribe, requestPermission } = env()
    expect(await enablePush(pushEnv, KEY)).toEqual({
      kind: "subscribed",
      json: JSON.stringify(JSON_OUT, null, 2),
    })
    expect(requestPermission).toHaveBeenCalled()
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(KEY),
    })
  })

  test("a refused permission is denied, and nothing subscribes", async () => {
    const { pushEnv, subscribe } = env({ answer: "denied" })
    expect(await enablePush(pushEnv, KEY)).toEqual({ kind: "denied" })
    expect(subscribe).not.toHaveBeenCalled()
  })

  test("a dismissed prompt is back to ready", async () => {
    const { pushEnv, subscribe } = env({ answer: "default" })
    expect(await enablePush(pushEnv, KEY)).toEqual({ kind: "ready" })
    expect(subscribe).not.toHaveBeenCalled()
  })

  test("reuses a subscription to our key", async () => {
    const existing = subscription()
    const { pushEnv, subscribe } = env({ existing })
    expect((await enablePush(pushEnv, KEY)).kind).toBe("subscribed")
    expect(subscribe).not.toHaveBeenCalled()
  })

  test("replaces a subscription to another key", async () => {
    const old = subscription("BAAA" + KEY.slice(4))
    const { pushEnv, subscribe } = env({ existing: old })
    expect((await enablePush(pushEnv, KEY)).kind).toBe("subscribed")
    expect(old.unsubscribe).toHaveBeenCalled()
    expect(subscribe).toHaveBeenCalled()
  })

  test("a failed subscribe shows its error's name and message", async () => {
    const { pushEnv } = env({
      subscribe: async () => {
        throw new DOMException("Registration failed", "AbortError")
      },
    })
    expect(await enablePush(pushEnv, KEY)).toEqual({
      kind: "failed",
      message: "AbortError: Registration failed",
    })
  })

  test("without a service worker it is unsupported, and nothing subscribes", async () => {
    const { pushEnv } = env({ worker: false })
    expect(await enablePush(pushEnv, KEY)).toEqual({ kind: "unsupported" })
  })
})

describe("review fixes", () => {
  // A push goes to the worker in charge. An older one has no push
  // listener, and Chrome shows its generic notification instead.
  test("a newer version still installing says to reopen the app too", async () => {
    // Right after a deploy the old worker is in charge while the new one
    // downloads: it has no push listener, so a test push sent now would
    // show Chrome's generic notice instead of ours.
    const { pushEnv } = env({ installing: true })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "waiting" })
  })

  test("a newer version waiting says to reopen the app first", async () => {
    const { pushEnv } = env({ waiting: true })
    expect(await pushState(pushEnv, KEY)).toEqual({ kind: "waiting" })
  })

  test("a browser that throws while checking shows the error, not 'Checking…'", async () => {
    const { pushEnv } = env({
      broken: new DOMException("Access denied", "SecurityError"),
    })
    expect(await pushState(pushEnv, KEY)).toEqual({
      kind: "failed",
      message: "SecurityError: Access denied",
    })
  })

  test("a browser that throws on Enable shows the error, not 'Enabling…'", async () => {
    const { pushEnv } = env({
      broken: new DOMException("Access denied", "SecurityError"),
    })
    expect(await enablePush(pushEnv, KEY)).toEqual({
      kind: "failed",
      message: "SecurityError: Access denied",
    })
  })

  test("a permission prompt that throws shows the error", async () => {
    const { pushEnv, requestPermission } = env()
    requestPermission.mockRejectedValue(new TypeError("no prompt"))
    expect(await enablePush(pushEnv, KEY)).toEqual({
      kind: "failed",
      message: "TypeError: no prompt",
    })
  })

  // Firefox only shows the prompt when it is asked for inside the tap
  // itself, before anything is awaited.
  test("Enable asks for permission before anything else", async () => {
    const { pushEnv, requestPermission, registration } = env()
    await enablePush(pushEnv, KEY)
    const [asked] = requestPermission.mock.invocationCallOrder
    const [looked] = registration.mock.invocationCallOrder
    expect(asked).toBeLessThan(looked ?? 0)
  })
})

// Copy and Share send the subscription JSON to the laptop. Each returns the
// status line the page shows next to the buttons.
describe("copySubscription", () => {
  test("copies the JSON and says so", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(
      async () => undefined
    )
    expect(await copySubscription({ writeText }, '{"a":1}')).toBe("Copied")
    expect(writeText).toHaveBeenCalledWith('{"a":1}')
  })

  test("a refused copy says how to copy by hand", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => {
      throw new DOMException("Denied", "NotAllowedError")
    })
    expect(await copySubscription({ writeText }, "{}")).toBe(
      "Copy failed: select the text and copy it"
    )
  })
})

describe("shareSubscription", () => {
  test("shares the JSON as text, with nothing to say after", async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(
      async () => undefined
    )
    expect(await shareSubscription(share, '{"a":1}')).toBe("")
    expect(share).toHaveBeenCalledWith({
      title: "Driftnet push subscription",
      text: '{"a":1}',
    })
  })

  test("closing the share sheet needs no message", async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {
      throw new DOMException("Share canceled", "AbortError")
    })
    expect(await shareSubscription(share, "{}")).toBe("")
  })

  test("a share that fails points to Copy", async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {
      throw new DOMException("No activation", "NotAllowedError")
    })
    expect(await shareSubscription(share, "{}")).toBe(
      "Share failed: use Copy instead"
    )
  })
})
