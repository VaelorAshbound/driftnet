// What the Notifications screen shows and does (DN-23). Its looks:
// notifications-screen.tsx.
import { signInFor } from "#/lib/sign-in-page"
import { VAPID_PUBLIC_KEY } from "#/lib/vapid"
import { deviceName } from "../../auth/device-name"
import type { NotificationKind, PushView } from "../../contract"
import { type Refused, tooManyTries } from "../auth-call"
import { type PageHost, watchPage } from "../page-watch"
import { callApi } from "../rpc-call"
import {
  type PushWindow,
  type Standing,
  thisBrowser,
  type ThisBrowser,
} from "./this-browser"

export const HERE = "notifications-here"
export const OTHERS = "notifications-others"
export const TRY_AGAIN = "notifications-again"
export const removeId = (id: string) => `remove-${id}`
export const undoId = (id: string) => `undo-${id}`

export type Device = PushView["devices"][number]
type CardName = "here" | "kinds" | "others"

export type NotificationsState = {
  /** What our server has; null until it came. */
  view: PushView | null
  standing: Standing | null
  /** What the switches show: a tap is there before our server has it. */
  mutedKinds: readonly NotificationKind[]
  /** Removed in this visit: Undo stands in their place. */
  removed: readonly Device[]
  failed: boolean
  offline: boolean
  busy: boolean
  said: { card: CardName; text: string } | null
  focus: { field: string } | null
}

const START: NotificationsState = {
  view: null,
  standing: null,
  mutedKinds: [],
  removed: [],
  failed: false,
  offline: false,
  busy: false,
  said: null,
  focus: null,
}

export type Here =
  | "loading"
  | "unsupported"
  | "blocked"
  | "off"
  | "stopped"
  | "on"

/** How it stands with the browser this is open in. */
export function hereOf({ view, standing }: NotificationsState): Here {
  if (!view || !standing) return "loading"
  if (standing.kind !== "subscribed") return standing.kind
  // It believes it gets them, but our server knows better: the push service
  // dropped it, or another device removed it.
  return view.devices.some(({ isThis }) => isThis) ? "on" : "stopped"
}

/** The others, and those just removed, each where it was. */
export const othersOf = ({ view, removed }: NotificationsState) =>
  [
    ...(view?.devices ?? [])
      .filter(({ isThis }) => !isThis)
      .map((device) => ({ ...device, isRemoved: false })),
    ...removed.map((device) => ({ ...device, isRemoved: true })),
  ].toSorted(
    (a, b) =>
      a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1)
  )

function words(no: Refused): string {
  if (no.kind === "limited") return tooManyTries(Math.ceil(no.seconds / 60))
  return "That didn’t go through. Try again."
}

const isSame = (
  a: readonly NotificationKind[],
  b: readonly NotificationKind[]
) => a.length === b.length && a.every((kind) => b.includes(kind))

/** A button's: its value is the device's id. */
type Pressed = { currentTarget: { value: string } }
/** A switch's: it is called what it sends. */
type Flipped = { currentTarget: { name: string; checked: boolean } }

export type NotificationsPage = ReturnType<typeof notificationsPage>

export function notificationsPage({
  api = callApi,
  publicKey = VAPID_PUBLIC_KEY,
}: { api?: typeof callApi; publicKey?: string } = {}) {
  let state = START
  let host: PageHost | undefined
  let browser: ThisBrowser | undefined
  let deviceLabel = ""
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  let newest = { nth: 0, answer: Promise.resolve(true) }
  let isSaving = false
  /** Another device was first. Until the next answer, the switches show what
   *  can't be saved any more. */
  let hasConflict = false
  const listeners = new Set<() => void>()
  const set = (next: Partial<NotificationsState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  /** Nobody is signed in any more: the same way out as session-watch.ts. */
  function leave() {
    const { pathname = "/", search = "" } = host?.location ?? {}
    host?.location.replace(signInFor(`${pathname}${search}`, "signed-out"))
  }

  /** What there is to show: whether it came. When it is asked for again
   *  meanwhile, that answer counts. */
  function ask(): Promise<boolean> {
    const nth = ++loads
    newest = { nth, answer: load(nth) }
    return newest.answer
  }

  /** What is there already stays when nothing comes; so do switches that are
   *  being saved, except after a conflict. */
  async function load(mine: number): Promise<boolean> {
    set({ failed: false })
    const none: Standing = { kind: "unsupported" }
    const standing = (await browser?.standing().catch(() => none)) ?? none
    const endpoint =
      standing.kind === "subscribed" ? standing.endpoint : undefined
    const got = await api((ours) => ours.push.get({ endpoint }))
    if (mine !== loads) return newest.nth > mine ? newest.answer : true
    if (got.kind === "signed-out") {
      hasConflict = false
      leave()
      return true
    }
    if (got.kind !== "done") {
      set({ failed: !state.view })
      return false
    }
    const back = new Set(got.value.devices.map(({ id }) => id))
    // While switches are being saved, neither they nor their version: with
    // another device's version, its choice would be saved over.
    const isKept = isSaving && !hasConflict
    // One that was saved meanwhile is newer than this answer.
    const isNewer = (state.view?.version ?? 0) > got.value.version
    const { mutedKinds, version } =
      ((isKept || isNewer) && state.view) || got.value
    set({
      standing,
      view: { ...got.value, mutedKinds, version },
      mutedKinds: isKept ? state.mutedKinds : mutedKinds,
      removed: state.removed.filter(({ id }) => !back.has(id)),
    })
    hasConflict = false
    return true
  }

  /** Not in the middle of a change: its own answer is the newer one. */
  const look = async () => state.busy || isSaving || ask()

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    await ask()
    set({ focus: { field: state.failed ? TRY_AGAIN : HERE } })
  }

  const isStopped = () => state.busy || state.offline || !state.view

  function start(card: CardName) {
    loads += 1
    set({ busy: true, said: { card, text: "" }, focus: null })
  }
  const tell = (card: CardName, text: string) => set({ said: { card, text } })
  const end = (card: CardName, text: string, field?: string) =>
    set({
      busy: false,
      said: { card, text },
      focus: field ? { field } : null,
    })

  function refused(card: CardName, no: Refused) {
    if (no.kind === "signed-out") leave()
    end(card, words(no))
  }

  async function turnOn() {
    if (isStopped()) return
    const isDead = hereOf(state) === "stopped"
    start("here")
    const now = await browser?.turnOn(isDead).catch(() => null)
    if (!now) return refused("here", { kind: "failed" })
    if (now.kind !== "subscribed") {
      set({ standing: now })
      const text =
        now.kind === "off"
          ? "Nothing changed. Notifications are still off."
          : ""
      return end("here", text, now.kind === "off" ? undefined : HERE)
    }
    const subscription = now.subscription.toJSON() as never
    const got = await api((ours) =>
      ours.push.subscribe({ subscription, deviceLabel })
    )
    if (got.kind !== "done") return refused("here", got)
    if (!(await ask())) return refused("here", { kind: "failed" })
    end("here", "Notifications are on. Send a test to see one.", HERE)
  }

  const here = () => state.view?.devices.find(({ isThis }) => isThis)
  /** Newer than a list that is on its way. */
  function setDevices(view: PushView) {
    loads += 1
    set({ view })
  }
  /** Off the list, on this screen. */
  function drop(id: string) {
    const { view } = state
    if (!view) return
    const devices = view.devices.filter((device) => device.id !== id)
    setDevices({ ...view, devices })
  }

  async function turnOff() {
    const device = here()
    if (isStopped() || !device) return
    start("here")
    const got = await api((ours) =>
      ours.push.remove({ id: device.id, isRemoved: true })
    )
    if (got.kind !== "done") return refused("here", got)
    // Our server sends nothing any more, whatever the browser says to this.
    await browser?.turnOff().catch(() => undefined)
    drop(device.id)
    set({ standing: { kind: "off" } })
    end("here", "Notifications are off on this device.", HERE)
  }

  async function test() {
    const device = here()
    if (isStopped() || !device) return
    start("here")
    const got = await api((ours) => ours.push.test({ id: device.id }))
    const isGone =
      got.kind === "missing" ||
      (got.kind === "done" && got.value.status === "expired")
    if (isGone) {
      drop(device.id)
      return end("here", "", HERE)
    }
    if (got.kind !== "done") return refused("here", got)
    end("here", "Sent. It should arrive in a few seconds.")
  }

  async function mark(id: string, isRemoved: boolean) {
    const device = othersOf(state).find((one) => one.id === id)
    const { view } = state
    if (isStopped() || !device || !view) return
    start("others")
    const got = await api((ours) => ours.push.remove({ id, isRemoved }))
    if (got.kind !== "done") return refused("others", got)
    const { isRemoved: _was, ...plain } = device
    const removed = state.removed.filter((one) => one.id !== id)
    if (isRemoved) {
      drop(id)
      set({ removed: [...removed, plain] })
    } else if (!got.value.changed) {
      // Taken back already, here or elsewhere; or it is too late.
      if (!(await ask())) return refused("others", { kind: "failed" })
      if (!state.view?.devices.some((one) => one.id === id)) {
        set({ removed })
        return end("others", "It’s too late to undo that.", OTHERS)
      }
    } else {
      const devices = [...(state.view ?? view).devices, plain]
      set({ removed })
      setDevices({ ...(state.view ?? view), devices })
    }
    end(
      "others",
      `${device.label} ${isRemoved ? "gets nothing any more." : "gets notifications again."}`,
      isRemoved ? undoId(id) : removeId(id)
    )
  }

  const shown = () => state.view?.mutedKinds ?? []
  /** Back to what our server has. */
  function giveUp(no: Refused) {
    hasConflict = false
    set({ mutedKinds: shown() })
    if (no.kind === "signed-out") leave()
    tell("kinds", words(no))
  }

  /** Until our server has what the switches show; a tap meanwhile goes with
   *  the next one. */
  async function saveKinds() {
    isSaving = true
    let isOverruled = false
    const isOver = () => !hasConflict && isSame(state.mutedKinds, shown())
    while (!isOver()) {
      // Read again each time: a device may have come or gone meanwhile.
      const { view } = state
      if (!view) break
      const wanted = [...state.mutedKinds]
      if (hasConflict) {
        const isThere = await ask()
        // The same as wanted: the answer to this device's own change was lost
        // on the way, and it is that other device.
        isOverruled = isThere && !isSame(state.mutedKinds, wanted)
        if (!isThere) giveUp({ kind: "failed" })
        continue
      }
      const { version } = view
      const got = await api((ours) =>
        ours.push.setMuted({ mutedKinds: wanted, expectedVersion: version })
      )
      if (got.kind === "conflict") hasConflict = true
      else if (got.kind !== "done") {
        isOverruled = false
        giveUp(got)
      } else {
        const { version: saved } = got.value
        set({
          view: { ...(state.view ?? view), mutedKinds: wanted, version: saved },
        })
      }
    }
    isSaving = false
    if (isOverruled)
      tell(
        "kinds",
        "These changed on another device. You’re seeing the newest."
      )
  }

  function flip(kind: NotificationKind, isOn: boolean) {
    if (isStopped()) return
    loads += 1
    const others = state.mutedKinds.filter((one) => one !== kind)
    set({ mutedKinds: isOn ? others : [...others, kind], said: null })
    if (!isSaving) void saveKinds()
  }

  return {
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    watch(on: PageHost & PushWindow) {
      host = on
      browser = thisBrowser(on, publicKey)
      deviceLabel = deviceName(on.navigator.userAgent)
      const stop = watchPage(on, {
        offline: (offline) => set({ offline }),
        look,
      })
      return () => {
        stop()
        loads += 1
        host = undefined
      }
    },
    on: {
      tryAgain: () => void tryAgain(),
      turnOn: () => void turnOn(),
      turnOff: () => void turnOff(),
      test: () => void test(),
      remove: ({ currentTarget }: Pressed) =>
        void mark(currentTarget.value, true),
      undo: ({ currentTarget }: Pressed) =>
        void mark(currentTarget.value, false),
      flip: ({ currentTarget: { name, checked } }: Flipped) =>
        flip(name as NotificationKind, checked),
    },
  }
}
