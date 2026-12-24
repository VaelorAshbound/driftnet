import { count, like } from "drizzle-orm"
import { afterEach, vi } from "vite-plus/test"
import { sessions, verifications } from "#/modules/foundation/schema.ts"
import { accountPage } from "#/modules/foundation/ui/devices/account-page.ts"
import { devicePasskeys } from "#/modules/foundation/ui/device-passkeys.ts"
import { useDevice } from "./device.ts"
import { captureLogs } from "./logs.ts"
import { openBrowser, useOwner } from "./sign-in.ts"

/** The cards of Sign-in and devices without their looks (DN-19), with our
 *  real server and a made-up device. */
export function useAccountPage() {
  const owner = useOwner()
  const mine = useDevice(owner)
  const leave = { now: () => {} }
  afterEach(() => leave.now())

  /** The owner, signed in on one more device. */
  async function another() {
    const other = openBrowser(owner.db)
    await other.typePassword()
    await other.typeCode()
    // Each code counts once, whoever types it.
    await owner.db
      .delete(verifications)
      .where(like(verifications.identifier, "totp-%"))
  }

  /** The page of someone signed in, `others` more devices, and maybe a passkey
   *  on this one. */
  async function open({ others = 0, passkey = false, onLine = true } = {}) {
    const logs = captureLogs()
    for (let nth = 0; nth < others; nth += 1) await another()
    await mine.browser(true)
    if (passkey)
      await devicePasskeys.add({
        signal: new AbortController().signal,
        onAnswered: () => {},
      })
    const memory = {
      hasPasskey: () => passkey,
      passkeyGone: vi.fn<() => void>(),
    }
    const page = accountPage({ memory })
    const replace = vi.fn<(to: string | URL) => void>()
    const document = Object.assign(new EventTarget(), {
      visibilityState: "visible" as DocumentVisibilityState,
      activeElement: null as { id: string } | null,
    })
    const host = Object.assign(new EventTarget(), {
      navigator: { onLine },
      location: { pathname: "/more/devices", search: "", replace },
      document,
    })
    leave.now = page.watch(host)
    if (onLine) await vi.waitUntil(() => page.state().devices !== null)
    const comeBack = () => document.dispatchEvent(new Event("visibilitychange"))
    const connect = (now: boolean) => {
      host.navigator.onLine = now
      host.dispatchEvent(new Event(now ? "online" : "offline"))
    }
    return {
      page,
      memory,
      logs,
      replace,
      comeBack,
      connect,
      focusOn: (id: string) => {
        document.activeElement = { id }
      },
      other: () => {
        const found = page.state().devices?.find((one) => !one.isCurrent)
        if (!found) throw new Error("no other device")
        return found.sessionId
      },
    }
  }

  const signedIn = async () =>
    (await owner.db.select({ n: count() }).from(sessions))[0]?.n

  /** As if the owner had signed in that long ago. */
  const age = (minutes: number) =>
    owner.db
      .update(sessions)
      .set({ createdAt: new Date(Date.now() - minutes * 60_000) })

  return { owner, mine, open, another, signedIn, age }
}
