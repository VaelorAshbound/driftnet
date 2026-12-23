import { inTime } from "#/lib/in-time"
import type { Router, refresh as work } from "#/modules/foundation/ui/update"

/** What the circle is at: away, turning, or showing that it's done. */
export type Phase = "idle" | "busy" | "done"

type Circle = {
  phase: Phase
  setPhase: (phase: Phase) => void
  router: Router
}
type Update = { refresh: typeof work }

/** Long enough to be seen, and for a screen reader to start on it: most
 *  refreshes are over in a blink. */
const SEEN = 500
const READ = 1500

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The same by a tap or a click, for who can't pull (WCAG 2.5.7): it presses
 *  the circle, which does the work and shows it (refresh-button.tsx). */
export const pressRefresh = () =>
  document.querySelector<HTMLElement>("[data-slot=refresh]")?.click()

/**
 * A press on Refresh, by a pull (pull.ts), a key or a screen reader. The
 * work is in foundation/ui/update.ts, which is loaded after the page, with
 * the toasts. If that file never came, the page itself loads again, as the
 * browser's own pull did.
 */
export const refresh =
  (
    { phase, setPhase, router }: Circle,
    load: () => Promise<Update> = () =>
      import("#/modules/foundation/ui/update"),
    reload: () => void = () => location.reload()
  ) =>
  async () => {
    if (phase !== "idle") return
    setPhase("busy")
    const work = inTime(load()).then(
      (update) => update.refresh(router),
      () => {
        reload()
        return false
      }
    )
    const [isCurrent] = await Promise.all([work, pause(SEEN)])
    if (isCurrent) {
      setPhase("done")
      await pause(READ)
    }
    setPhase("idle")
  }
