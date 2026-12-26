import { type ComponentProps, lazy, Suspense, useEffect, useState } from "react"
import { dropTaps } from "#/lib/early-taps"
import type LeadListNow from "./lead-list"
import type { Brought } from "./lead-list"
import { WaitingScreen } from "./waiting-list"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const LeadList = lazy(() => import("./lead-list"))

/** More than our server takes to give up (server/first-leads.ts): what isn't
 *  here by now was lost on the way. */
const LATE_MS = 5000

/** Until they came or you left. */
export function ifLate(
  later: Promise<unknown>,
  act: () => void,
  lateMs: number
): () => void {
  const timer = setTimeout(act, lateMs)
  const stop = () => clearTimeout(timer)
  void later.then(stop)
  return stop
}

type Props = Omit<ComponentProps<typeof LeadListNow>, "brought"> & {
  brought: Brought
  lateMs?: number | undefined
}

/** The list, with what the page brought (ADR 0017). It waits for leads that
 *  come after the page, but not for good: a new list asks for them itself. */
export function LeadsTab({ brought, lateMs = LATE_MS, ...list }: Props) {
  const { later } = brought
  const [isLate, setLate] = useState(false)
  useEffect(
    () => later && ifLate(later, () => setLate(true), lateMs),
    [later, lateMs]
  )
  // The list's script comes with its leads, and may come after you left.
  useEffect(() => () => dropTaps(window), [])
  return (
    <Suspense key={isLate ? "late" : "brought"} fallback={<WaitingScreen />}>
      <LeadList {...list} brought={isLate ? {} : brought} />
    </Suspense>
  )
}
