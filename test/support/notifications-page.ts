// The Notifications screen without its looks (DN-23): our real procedures,
// and a made-up browser.
import { createRouterClient } from "@orpc/server"
import { afterEach, vi } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { keyBytes } from "#/modules/foundation/ui/push-key.ts"
import { foundationRouter } from "#/modules/foundation/api/router.ts"
import {
  hereOf,
  notificationsPage,
} from "#/modules/foundation/ui/notifications/notifications-page.ts"
import { type callApi, refusal } from "#/modules/foundation/ui/rpc-call.ts"
import { VAPID_PUBLIC_KEY } from "#/lib/vapid.ts"
import { callOf } from "./context.ts"
import { newPush } from "./push.ts"

/** What Chrome gives: a point on P-256, and a secret. */
const KEYS = { p256dh: VAPID_PUBLIC_KEY, auth: "AAAAAAAAAAAAAAAAAAAAAA" }

/** `answers`: what the owner says when the browser asks. */
export function newBrowser(
  name: string,
  { answers = "granted" as NotificationPermission, hasPush = true } = {}
) {
  let nth = 0
  type Mine = ReturnType<typeof make>
  let current: Mine | null = null
  const make = (applicationServerKey: ArrayBuffer) => {
    const endpoint = `https://fcm.googleapis.com/${name}-${(nth += 1)}`
    return {
      endpoint,
      options: { applicationServerKey },
      toJSON: () => ({ endpoint, expirationTime: null, keys: KEYS }),
      unsubscribe: async () => {
        current = null
        return true
      },
    }
  }
  const registration = {
    pushManager: {
      getSubscription: async () => current,
      subscribe: async ({
        applicationServerKey: key,
      }: {
        applicationServerKey: Uint8Array<ArrayBuffer>
      }) => (current = make(key.buffer)),
    },
  }
  const notification = {
    permission: "default" as NotificationPermission,
    requestPermission: vi.fn<() => Promise<NotificationPermission>>(
      async () => {
        notification.permission = answers
        return answers
      }
    ),
  }
  return {
    notification,
    registration,
    subscription: () => current,
    /** As one made with another key. */
    withOtherKey: () => {
      current = make(keyBytes("AAAA").buffer)
    },
    window: {
      navigator: {
        onLine: true,
        userAgent: "Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile",
        serviceWorker: {
          ready: Promise.resolve(registration),
          getRegistration: async () => registration,
        },
      },
      ...(hasPush && { PushManager: {}, Notification: notification }),
    },
  }
}

export function useNotificationsPage() {
  const leave: (() => void)[] = []
  afterEach(() => {
    for (const go of leave.splice(0)) go()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  /** `others`: how the push services of other devices answer. */
  return async function open(...others: Parameters<typeof newPush>[0]) {
    const push = await newPush(others)
    /** `loses`: the next answer doesn't come back. `holds`: they wait.
     *  `before`, `after`: what the nth question waits for, and its answer. */
    const server = {
      signedIn: true,
      works: true,
      worksFor: Infinity,
      loses: false,
      asked: 0,
      read: 0,
      holds: Promise.resolve(),
      before: new Map<number, Promise<void>>(),
      after: new Map<number, Promise<void>>(),
    }
    const ours = createRouterClient(foundationRouter, {
      context: () =>
        callOf({
          db: push.db,
          jobs: push,
          readSession: async () => ({
            cookies: [],
            ...(server.signedIn && {
              session: {
                ownerId: newId(),
                sessionId: newId(),
                method: "passkey" as const,
                expiresAt: new Date(Date.now() + 60 * 60_000),
              },
            }),
          }),
        }),
    })
    const api: typeof callApi = async (ask) => {
      const nth = (server.asked += 1)
      if (!server.works || (server.worksFor -= 1) < 0) return { kind: "failed" }
      try {
        await server.before.get(nth)
        const value = await ask(ours as never)
        server.read += 1
        await server.after.get(nth)
        await server.holds
        if (!server.loses) return { kind: "done", value }
        server.loses = false
        return { kind: "failed" }
      } catch (error) {
        return refusal(error)
      }
    }

    /** This screen, open in that browser. */
    async function show(browser = newBrowser("phone")) {
      const replace = vi.fn<(to: string | URL) => void>()
      const document = Object.assign(new EventTarget(), {
        visibilityState: "visible" as DocumentVisibilityState,
      })
      const host = Object.assign(new EventTarget(), browser.window, {
        location: { pathname: "/more/notifications", search: "", replace },
        document,
      })
      const page = notificationsPage({ api })
      leave.push(page.watch(host as never))
      await vi.waitUntil(() => page.state().view || page.state().failed)
      const settled = () =>
        vi.waitUntil(() => !page.state().busy, { timeout: 5000 })
      const press = (name: "turnOn" | "turnOff" | "test") => async () => {
        page.on[name]()
        await settled()
      }
      return {
        page,
        browser,
        replace,
        settled,
        here: () => hereOf(page.state()),
        said: () => page.state().said?.text,
        turnOn: press("turnOn"),
        turnOff: press("turnOff"),
        test: press("test"),
        mark: async (name: "remove" | "undo", value: string) => {
          page.on[name]({ currentTarget: { value } })
          await settled()
        },
        flip: (name: string, checked: boolean) =>
          page.on.flip({ currentTarget: { name, checked } }),
        comeBack: () => document.dispatchEvent(new Event("visibilitychange")),
        connect: (now: boolean) => {
          host.navigator.onLine = now
          host.dispatchEvent(new Event(now ? "online" : "offline"))
        },
      }
    }
    return { ...push, ours, api, server, show }
  }
}
