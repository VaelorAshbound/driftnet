// One key for each thing you do in the Leads list, on a wide window (DN-70).
// The card that names them and turns them off: keys-card.tsx.
import { listeners } from "#/modules/foundation/client"
import type { LeadStatus } from "../../contract"
import type { LeadsPage } from "./leads-page"
import { leadAt, openOf, rowOf, SEARCH } from "./places"

export const KEYS = [
  ["J", "Next"],
  ["K", "Back"],
  ["Enter", "Open"],
  ["S", "Save"],
  ["D", "Dismiss"],
  ["Z", "Undo"],
  ["/", "Search"],
] as const

const KEPT = "driftnet.leads-keys"

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

/** Whether they are on, on this device. One key is easily hit by accident,
 *  or by a voice: they can be turned off (WCAG 2.1.4). */
export function keysChoice(store: () => Store) {
  const { subscribe, tell } = listeners()
  /** Storage can be refused: then it lasts as long as the page. */
  let isOn: boolean | undefined
  const kept = () => {
    try {
      return store().getItem(KEPT) !== "off"
    } catch {
      return true
    }
  }
  const choice = {
    subscribe,
    isOn: () => (isOn ??= kept()),
    turn(on: boolean) {
      isOn = on
      try {
        if (on) store().removeItem(KEPT)
        else store().setItem(KEPT, "off")
      } catch {
        // Not worth a word.
      }
      tell()
    },
    flip: () => choice.turn(!choice.isOn()),
  }
  return choice
}
export const keys = keysChoice(() => window.localStorage)

type Pressed = Pick<
  KeyboardEvent,
  | "altKey"
  | "ctrlKey"
  | "metaKey"
  | "key"
  | "repeat"
  | "preventDefault"
  | "target"
>
type On = {
  page: Pick<LeadsPage, "decide" | "undo" | "state">
  /** The one beside the list: what you see there is what the keys mean. */
  peeked: string | undefined
  document: Pick<Document, "activeElement" | "getElementById" | "querySelector">
  isWide: () => boolean
}

/** Until what this gives back is called. */
export function listenForKeys(
  on: Pick<Window, "addEventListener" | "removeEventListener" | "matchMedia"> &
    Pick<On, "document">,
  page: On["page"],
  peeked: { current: On["peeked"] }
) {
  const { document } = on
  const isWide = () => on.matchMedia("(width >= 64rem)").matches
  const press = (event: KeyboardEvent) =>
    onKey(event, { page, peeked: peeked.current, document, isWide })
  on.addEventListener("keydown", press)
  return () => on.removeEventListener("keydown", press)
}

const FIELD = "input, textarea, select, [contenteditable]"
const isTyping = (target: EventTarget | null) =>
  Boolean((target as Partial<Element> | null)?.closest?.(FIELD))

/** Over the page: its own keys count, not ours. A message isn't one. */
const OVER = '[data-slot="drawer-popup"], [role="alertdialog"], [role="menu"]'

export function onKey(event: Pressed, { page, peeked, document, isWide }: On) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (isTyping(event.target) || !isWide()) return
  if (document.querySelector(OVER)) return
  const { rows, unseen } = page.state()
  const ids = (rows ?? []).slice(unseen).map(({ leadId }) => leadId as string)
  const at = ids.indexOf(leadAt(document.activeElement) ?? "")
  const go = (to: number) => {
    const row = document.getElementById(rowOf(ids[to] ?? ""))
    row?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: "nearest" })
  }
  /** From its row the focus goes on to the next one. */
  const decide = (to: LeadStatus) => {
    if (!peeked) return
    if (ids[at] !== peeked) go(ids.indexOf(peeked))
    void page.decide(peeked, to)
  }
  const does: Record<string, () => void> = {
    j: () => go(at + 1),
    k: () => go(at < 0 ? 0 : at - 1),
    s: () => decide("saved"),
    d: () => decide("dismissed"),
    z: () => void page.undo(),
    enter: () => document.getElementById(openOf(ids[at] ?? ""))?.click(),
    "/": () => document.getElementById(SEARCH)?.focus(),
  }
  const key = event.key.toLowerCase()
  // On a button or a link in the row, Enter is theirs.
  const isOnRow = document.activeElement?.id === rowOf(ids[at] ?? "")
  const act = key === "enter" && !isOnRow ? undefined : does[key]
  if (!act) return
  event.preventDefault()
  // Held down, it goes on through the list, but decides once.
  if (event.repeat && !/^[jk]$/i.test(event.key)) return
  act()
}
