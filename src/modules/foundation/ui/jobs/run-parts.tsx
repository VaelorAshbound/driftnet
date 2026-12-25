// What the list and a run's own page show of a run (DN-21).
import {
  ArrowClockwiseIcon,
  CheckCircleIcon,
  ClockIcon,
  HourglassIcon,
  type Icon,
  MinusCircleIcon,
  SpinnerIcon,
  XCircleIcon,
} from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert"
import { Button } from "#/components/ui/button"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import { timeOf } from "#/lib/when-loaded"
import type { JobRun } from "../../contract"
import { OFFLINE_WHY } from "../devices/passkeys-flow"
import { idOf, type JobsPage, type JobsState } from "./jobs-page"
import { clock, faceOf, runLine, type Face } from "./words"

const FACES: Record<Face, { Icon: Icon; className?: string }> = {
  queued: { Icon: ClockIcon, className: "text-muted-foreground" },
  waiting: { Icon: HourglassIcon, className: "text-muted-foreground" },
  running: {
    Icon: SpinnerIcon,
    className: "text-brand motion-safe:animate-spin",
  },
  done: { Icon: CheckCircleIcon, className: "text-brand" },
  skipped: { Icon: MinusCircleIcon, className: "text-muted-foreground" },
  failed: { Icon: XCircleIcon, className: "text-destructive" },
}

/** The line beside it says the same in words. */
export function StatusIcon({ run }: { run: JobRun }) {
  const { Icon, className } = FACES[faceOf(run)]
  return <Icon aria-hidden="true" className={className} />
}

/** Moves on every second, for a run whose line counts. */
export function countOn(run: JobRun, tick: (now: number) => void) {
  if (!["running", "waiting"].includes(faceOf(run))) return
  const timer = setInterval(() => tick(Date.now()), 1000)
  return () => clearInterval(timer)
}

/** `at`: when the run came from our server. */
export function RunLine({ run, at }: { run: JobRun; at: number }) {
  const [now, setNow] = useState(at)
  useEffect(() => countOn(run, setNow), [run])
  return runLine(run, Math.max(at, now))
}

/** What can be done about one that failed, and why that didn't work. */
export function RunActions({
  run,
  page,
  state: { busy, offline, stale, said },
  className,
}: {
  run: JobRun
  page: JobsPage
  state: JobsState
  className?: string
}) {
  const { runId, title, isDismissed } = run
  const off = offline || stale || busy !== null
  const problem = said?.problem?.runId === runId ? said.text : null
  if (run.status !== "failed" && !problem) return null
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Read out at the top of the page (Said). */}
      {problem ? <p>{problem}</p> : null}
      {run.status === "failed" ? (
        <div className="flex flex-wrap gap-2">
          {isDismissed ? null : (
            <Button
              type="button"
              size="sm"
              id={idOf.retry(runId)}
              aria-label={`Retry ${title}`}
              disabled={off}
              focusableWhenDisabled
              aria-describedby={offline ? OFFLINE_WHY : undefined}
              value={runId}
              onClick={page.on.retry}
            >
              {busy === idOf.retry(runId) ? (
                <Spinner aria-label="Starting it again" />
              ) : (
                <ArrowClockwiseIcon aria-hidden="true" />
              )}
              Retry
            </Button>
          )}
          {/* The same button either way: the focus stays on it. */}
          <Button
            key="dismiss"
            type="button"
            size="sm"
            variant="secondary"
            id={idOf.dismiss(runId)}
            aria-label={
              isDismissed ? `Undo dismiss ${title}` : `Dismiss ${title}`
            }
            disabled={off}
            focusableWhenDisabled
            aria-describedby={offline ? OFFLINE_WHY : undefined}
            value={runId}
            onClick={isDismissed ? page.on.undo : page.on.dismiss}
          >
            {busy === idOf.dismiss(runId) ? (
              <Spinner aria-label="Saving" />
            ) : null}
            {isDismissed ? "Undo dismiss" : "Dismiss"}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export const Offline = ({
  what,
  state: { at, keptAt },
}: {
  what: string | null
  state: Pick<JobsState, "at" | "keptAt">
}) => (
  // Not a status: the frame says that you are offline (offline-bar.tsx).
  <Alert role={undefined}>
    <AlertTitle>Offline</AlertTitle>
    <AlertDescription>
      {what
        ? `Showing ${what} as of ${keptAt ? timeOf(keptAt) : clock(new Date(at))}. `
        : ""}
      <span id={OFFLINE_WHY}>Changes need a connection.</span>
    </AlertDescription>
  </Alert>
)

/** Read out, whatever is in sight. There before its words. */
export const Said = ({ said }: Pick<JobsState, "said">) => (
  <output className="sr-only">{said?.text}</output>
)
