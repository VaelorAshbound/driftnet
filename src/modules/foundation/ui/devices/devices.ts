// Where you are signed in, and signing a device out (DN-19). The card:
// devices-card.tsx.
import { SIGN_IN } from "#/lib/sign-in-page"
import type { SignedInDevice } from "../../contract"
import { callAuth, type Refused } from "../auth-call"
import { kept } from "../kept"
import type { Got } from "../rpc-call"
import type { AccountPage } from "./account-page"

export const DEVICES_TITLE = "devices-title"
export const HERE = "sign-out-here"
export const OTHERS = "sign-out-others"
export const TRY_AGAIN = "load-again"

const dayOf = (at: number) => new Date(at).toDateString()
const DAY = 24 * 60 * 60_000

/** To the day, as it is kept. */
export function lastActive(seen: Date, now: number): string {
  const day = seen.toDateString()
  if (day === dayOf(now)) return "Active today"
  if (day === dayOf(now - DAY)) return "Active yesterday"
  return `Last active ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(seen)}`
}

/** A button's: its value is the session's id. */
type Pressed = { currentTarget: { value: string } }

export function devicesActions(page: AccountPage) {
  const { act, api, state } = page
  const others = () => state().devices?.filter((one) => !one.isCurrent) ?? []

  async function signOut(id: string) {
    const device = others().find(({ sessionId }) => sessionId === id)
    if (!device) return
    const { sessionId } = device
    const focus = { field: DEVICES_TITLE }
    await act(
      "devices",
      id,
      () => api((ours) => ours.session.revoke({ sessionId })),
      {
        done: ({ revoked }) =>
          revoked
            ? {
                devices: without(state().devices, [device]),
                said: said(`${device.device} is signed out.`),
                focus,
              }
            : {
                gone: [...state().gone, id],
                said: said(`${device.device} was already signed out.`),
                focus,
              },
      }
    )
  }

  async function signOutOthers() {
    await act(
      "devices",
      OTHERS,
      () => api((ours) => ours.session.revokeOthers()),
      {
        done: () => ({
          devices: without(state().devices, others()),
          said: said("All other devices are signed out."),
          focus: { field: DEVICES_TITLE },
        }),
      }
    )
  }

  async function signOutHere() {
    const answer = await act(
      "devices",
      HERE,
      async (): Promise<Got<unknown> | Refused> => {
        const told = await callAuth("/sign-out", {})
        if ("refused" in told) return told.refused
        await kept.forget()
        return { kind: "done", value: told.body }
      }
    )
    if (answer) page.leaveFor(SIGN_IN)
  }

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    page.set({ failed: false, focus: { field: DEVICES_TITLE } })
    await page.load()
    if (state().failed) page.set({ focus: { field: TRY_AGAIN } })
  }

  return {
    tryAgain,
    signOut,
    onSignOut: (event: Pressed) => signOut(event.currentTarget.value),
    signOutOthers,
    signOutHere,
  }
}

const said = (text: string) => ({ card: "devices" as const, text })

const without = (all: SignedInDevice[] | null, some: SignedInDevice[]) =>
  all?.filter((one) => !some.includes(one)) ?? null
