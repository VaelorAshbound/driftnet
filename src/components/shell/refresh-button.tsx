import { useState } from "react"
import { ArrowClockwiseIcon, CheckIcon } from "@phosphor-icons/react"
import { useRouter } from "@tanstack/react-router"
import { cn } from "#/lib/utils"
import { pullToRefresh } from "./pull"
import { type Phase, pressRefresh, refresh } from "./refresh"
import { round } from "./top-bar"

const SAYS = { idle: "", busy: "Refreshing…", done: "Up to date" }

/**
 * Refresh (docs/design/screens.md, Everywhere): a glass circle that waits
 * above the window. It comes with the finger that pulls the screen down
 * (pull.ts), with the keyboard's focus, and while it works. `--pulled` is
 * the part of its way it has come. Its arrow turns with the finger; the
 * circle fills, gets a rim and grows a little when letting go is enough: by
 * day the fill alone is too close to the glass.
 */
export function RefreshButton() {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>("idle")
  return (
    <>
      <button
        ref={pullToRefresh}
        type="button"
        data-slot="refresh"
        aria-label="Refresh"
        aria-disabled={phase === "idle" ? undefined : true}
        data-phase={phase}
        onClick={refresh({ phase, setPhase, router })}
        className={cn(
          "glass fixed inset-x-0 top-(--top-row) z-20 mx-auto",
          round,
          "[--away:calc(100%+var(--top-row)+--spacing(7))] [--pulled:0] focus-visible:[--pulled:1] not-data-[phase=idle]:[--pulled:1]",
          "translate-y-[calc((var(--pulled)-1)*var(--away))] transition-[scale,translate] duration-(--duration-move) ease-out data-pulling:transition-[scale] data-pulling:duration-(--duration-fast) motion-reduce:transition-none motion-reduce:data-pulling:transition-none",
          "data-armed:scale-110 data-armed:bg-primary data-armed:text-primary-foreground data-armed:inset-ring-3 data-armed:inset-ring-brand"
        )}
      >
        {phase === "done" ? (
          <CheckIcon aria-hidden="true" />
        ) : (
          <ArrowClockwiseIcon
            aria-hidden="true"
            className={
              phase === "busy"
                ? "animate-spin motion-reduce:animate-pulse"
                : "rotate-[calc(var(--pulled)*270deg)]"
            }
          />
        )}
      </button>
      {/* Not a status: an empty one on every page would be in the way of
          the screens' own. */}
      <span data-slot="refresh-says" aria-live="polite" className="sr-only">
        {SAYS[phase]}
      </span>
    </>
  )
}

/** Refresh to tap, at the right end of More's bar; from 1024px the menu has
 *  it (menu.tsx). With large text it doesn't grow past 48px on a phone: the
 *  name needs the room. */
export function RefreshHere() {
  return (
    <button
      type="button"
      data-slot="refresh-here"
      aria-label="Refresh"
      onClick={pressRefresh}
      className={cn(
        round,
        "glass ml-auto size-[min(--spacing(12),13.4vw)] lg:hidden"
      )}
    >
      <ArrowClockwiseIcon aria-hidden="true" />
    </button>
  )
}
