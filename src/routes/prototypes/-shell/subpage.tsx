// A page one level below a More page (a run, a job, a Settings section)
// names itself in the top bar: "← Check job boards", and the bar's back
// arrow leads to where it came from. The frame owns the bar; the page tells
// it what to show while it is open.
import { createContext, useContext, useEffect, useRef } from "react"

export type Sub = { title: string; backTo: string; onBack: () => void }
/** Claim the bar (`sub`) or let go of it (null). Letting go only clears the
 *  bar if this owner still holds it: a page opening inside another may
 *  claim it before the outer one lets go. */
export type Claim = (owner: object, sub: Sub | null) => void

export const SubPageContext = createContext<Claim>(() => {})

/** The pages holding the bar, oldest first; the last one shows. */
export type Claims = readonly { owner: object; sub: Sub }[]

/** The stack after `owner` claims the bar (`sub`) or lets go (null). Pages
 *  nest (Engine > Jobs > a run), so a closed page hands the bar back to the
 *  one under it. */
export function claimed(held: Claims, owner: object, sub: Sub | null): Claims {
  const others = held.filter((item) => item.owner !== owner)
  return sub ? [...others, { owner, sub }] : others
}

/** Whether a page just opened: the page now on top was not in the stack
 *  before. A page closing (the one under it back on top) is not; a page
 *  that replaces another in one step (a run opened from a list) is. */
export function opened(before: readonly object[], now: Claims): boolean {
  const top = now.at(-1)
  return top !== undefined && !before.includes(top.owner)
}

/** While `title` is set, the top bar shows it with a back arrow that calls
 *  `onBack`. Pass null to leave the bar to the frame. */
export function useSubPage(
  title: string | null,
  backTo: string,
  onBack: () => void
) {
  const claim = useContext(SubPageContext)
  const owner = useRef({})
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })
  useEffect(() => {
    if (title === null) return
    const me = owner.current
    claim(me, { title, backTo, onBack: () => latest.current() })
    return () => claim(me, null)
  }, [claim, title, backTo])
}
