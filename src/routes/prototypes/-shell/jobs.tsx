// DN-12 run 4: the Jobs parts every variant uses: the runs (C3), their
// status, a run's details, the failed runs that need you, the schedule.
import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Card, Note } from "./account-ui"
import {
  JOBS,
  KEPT_DAYS,
  LIVE_RUN,
  LOADED_AT,
  PAGE_SIZE,
  PUSHED_RUN,
  RUNS,
  dayOf,
  duration,
  jobOf,
  stamp,
  startedAt,
  type Run,
  type RunStatus,
} from "./engine-data"
import { UiIcon, type UiName } from "./icons"

export type JobsState =
  | "ready"
  | "loading"
  | "empty"
  | "live"
  | "noresults"
  | "conflict"
  | "offline"
  | "error"

/** The id the offline note carries: actions it turns off point at it. */
export const OFF_ID = "e-off"

const STATUS: Record<RunStatus, { icon: UiName; word: string }> = {
  queued: { icon: "clock", word: "Queued" },
  running: { icon: "running", word: "Running" },
  waiting: { icon: "waiting", word: "Retry waiting" },
  done: { icon: "done", word: "Done" },
  skipped: { icon: "skipped", word: "Skipped" },
  failed: { icon: "failed", word: "Failed" },
}

export function StatusIcon({ status }: { status: RunStatus }) {
  return (
    <span className="e-status" data-status={status} aria-hidden="true">
      <UiIcon name={STATUS[status].icon} size={22} />
    </span>
  )
}

/** One line under the job name: the status word, then what it means. */
export function runLine(run: Run, elapsed: number): string {
  const word = STATUS[run.status].word
  switch (run.status) {
    case "running":
      return `${word} · attempt ${run.attempt} of ${run.maxAttempts} · started ${40 + elapsed} s ago`
    case "waiting":
      return `Tries again in ${run.retryIn ?? 5} min: ${run.errorText ?? ""}`
    case "failed":
      return `${word} after ${run.attempt} of ${run.maxAttempts} attempts: ${run.errorText ?? ""}`
    case "queued":
      return `${word} · ${run.summary ?? "Starts soon"}`
    default:
      return `${word} · ${run.summary ?? ""}`
  }
}

export type Runs = ReturnType<typeof useRuns>

/** The runs and what can happen to them: retry, dismiss, live updates. */
export function useRuns(state: JobsState, offline: boolean) {
  const [runs, setRuns] = useState<Run[]>(state === "empty" ? [] : RUNS)
  const [shown, setShown] = useState(PAGE_SIZE)
  const [dismissed, setDismissed] = useState<readonly string[]>([])
  const [incoming, setIncoming] = useState<Run | null>(null)
  const [said, setSaid] = useState("")
  const [elapsed, setElapsed] = useState(0)

  const running = runs.some((run) => run.status === "running")
  // "Started 40 s ago" ticks while something runs; nothing else moves.
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [running])

  // Live: the running audit finishes, then a new run starts. It joins the
  // top of the list only when you are at the top; otherwise a pill offers it.
  useEffect(() => {
    if (state !== "live") return
    const finish = setTimeout(() => {
      setRuns((list) =>
        list.map((run) =>
          run.status === "running"
            ? {
                ...run,
                status: "done",
                took: 52,
                summary: "Audit finished · 5 findings",
              }
            : run
        )
      )
    }, 4000)
    const arrive = setTimeout(() => {
      if (window.scrollY > 120) setIncoming(LIVE_RUN)
      else setRuns((list) => [LIVE_RUN, ...list])
    }, 7000)
    return () => {
      clearTimeout(finish)
      clearTimeout(arrive)
    }
  }, [state])

  const setStatus = (id: string, patch: Partial<Run>) =>
    setRuns((list) =>
      list.map((run) => (run.id === id ? { ...run, ...patch } : run))
    )

  const retry = (id: string) => {
    if (offline) return
    if (state === "conflict" && id === PUSHED_RUN) {
      setStatus(id, { status: "running", attempt: 1, at: 0 })
      setSaid("This run already started again, from another device.")
      return
    }
    setStatus(id, { status: "queued", summary: "Queued again", at: 0 })
    setSaid("Queued again.")
    setTimeout(() => {
      setStatus(id, { status: "running", attempt: 1 })
    }, 1500)
  }
  const dismiss = (id: string) => {
    if (offline) return
    setDismissed((list) => [...list, id])
    setSaid("Dismissed. It stays in the list.")
  }
  const undismiss = (id: string) => {
    setDismissed((list) => list.filter((item) => item !== id))
    setSaid("Back in Needs you.")
  }
  const showIncoming = () => {
    if (!incoming) return
    setRuns((list) => [incoming, ...list])
    setIncoming(null)
    window.scrollTo({ top: 0 })
  }

  const failed = runs.filter(
    (run) => run.status === "failed" && !dismissed.includes(run.id)
  )
  return {
    runs,
    shown,
    showMore: () => setShown((count) => count + PAGE_SIZE),
    dismissed,
    failed,
    incoming,
    showIncoming,
    said,
    elapsed,
    retry,
    dismiss,
    undismiss,
  }
}

/** A run as a row: tap for its details. */
export function RunRow({
  run,
  elapsed,
  onOpen,
  showJob = true,
}: {
  run: Run
  elapsed: number
  onOpen: (run: Run) => void
  showJob?: boolean
}) {
  const job = jobOf(run.jobId)
  return (
    <li>
      <button
        type="button"
        className="e-row"
        data-run={run.id}
        onClick={() => onOpen(run)}
      >
        <StatusIcon status={run.status} />
        <span className="e-row-text">
          <span className="a-strong">
            {showJob ? job.name : startedAt(run.at)}
          </span>
          <span className="t-meta e-line">{runLine(run, elapsed)}</span>
        </span>
        {showJob ? (
          <span className="t-meta e-when">{startedAt(run.at)}</span>
        ) : null}
        <span className="e-go" aria-hidden="true">
          <UiIcon name="chevron" size={20} />
        </span>
      </button>
    </li>
  )
}

/** Runs grouped by day, newest first. */
export function RunList({
  runs,
  elapsed,
  onOpen,
  showJob = true,
  headingLevel = 3,
}: {
  runs: Run[]
  elapsed: number
  onOpen: (run: Run) => void
  showJob?: boolean
  headingLevel?: 2 | 3
}) {
  const groups: { day: string; runs: Run[] }[] = []
  for (const run of runs) {
    const day = dayOf(run.at)
    const last = groups.at(-1)
    if (last && last.day === day) last.runs.push(run)
    else groups.push({ day, runs: [run] })
  }
  const Heading = headingLevel === 2 ? "h2" : "h3"
  return (
    <div className="e-days">
      {groups.map((group) => (
        <section key={group.day} className="e-day">
          <Heading className="t-meta s-group-head">{group.day}</Heading>
          {group.runs.some((run) => run.at > KEPT_DAYS * 24 * 60) ? (
            <p className="t-meta e-kept">
              Older than {KEPT_DAYS} days: kept as its job&rsquo;s latest run.
            </p>
          ) : null}
          <ul className="a-rows">
            {group.runs.map((run) => (
              <RunRow
                key={run.id}
                run={run}
                elapsed={elapsed}
                onOpen={onOpen}
                showJob={showJob}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** An action that offline turns off, with the reason read out. */
export function Act({
  off,
  className = "s-btn s-btn-quiet",
  label,
  onClick,
  children,
}: {
  off?: boolean
  className?: string
  label?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-disabled={off ? true : undefined}
      aria-describedby={off ? OFF_ID : undefined}
      onClick={off ? undefined : onClick}
    >
      {children}
    </button>
  )
}

/** Failed runs, first: each with Retry and Dismiss. */
export function NeedsYou({
  runs,
  offline,
  onOpen,
  title = "Needs you",
}: {
  runs: Runs
  offline: boolean
  onOpen: (run: Run) => void
  title?: string
}) {
  const recent = runs.runs.filter(
    (run) => run.status === "failed" && runs.dismissed.includes(run.id)
  )
  if (runs.failed.length === 0 && recent.length === 0) return null
  return (
    <Card id="e-needs" title={title} className="e-needs">
      {runs.failed.length === 0 ? (
        <p className="t-body">Nothing failed. All jobs are running.</p>
      ) : (
        <ul className="a-rows">
          {runs.failed.map((run) => (
            <li key={run.id} className="e-failed">
              <button
                type="button"
                className="e-row"
                data-run={run.id}
                onClick={() => onOpen(run)}
              >
                <StatusIcon status="failed" />
                <span className="e-row-text">
                  <span className="a-strong">{jobOf(run.jobId).name}</span>
                  <span className="t-meta e-line">
                    {startedAt(run.at)} · {run.errorText}
                  </span>
                </span>
              </button>
              <div className="e-acts">
                <Act
                  off={offline}
                  className="s-btn s-btn-main"
                  label={`Retry ${jobOf(run.jobId).name}`}
                  onClick={() => runs.retry(run.id)}
                >
                  <UiIcon name="retry" size={20} />
                  Retry
                </Act>
                <Act
                  off={offline}
                  label={`Dismiss ${jobOf(run.jobId).name}`}
                  onClick={() => runs.dismiss(run.id)}
                >
                  Dismiss
                </Act>
              </div>
            </li>
          ))}
        </ul>
      )}
      {recent.map((run) => (
        <p key={run.id} className="t-meta e-undo">
          {jobOf(run.jobId).name} dismissed.{" "}
          <button
            type="button"
            className="a-link"
            onClick={() => runs.undismiss(run.id)}
          >
            Undo
          </button>
        </p>
      ))}
    </Card>
  )
}

/** What runs next, soonest first. */
export function NextUp({ title = "Next up" }: { title?: string }) {
  return (
    <Card id="e-next" title={title}>
      <ul className="a-rows">
        {JOBS.map((job) => (
          <li key={job.id} className="e-next">
            <span className="e-row-text">
              <span className="a-strong">{job.name}</span>
              <span className="t-meta">{job.every}</span>
            </span>
            <span className="t-meta e-when">{job.next}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** The status and job filters, one row above the list. */
export type Filter = { status: "all" | "failed" | "running"; job: string }

/** All, Failed, Running: one row of chips. Failed and Running carry their
 *  count, so a failure shows without a separate note. */
export function StatusChips({
  value,
  onChange,
  failed,
  running,
}: {
  value: Filter
  onChange: (value: Filter) => void
  failed: number
  running: number
}) {
  const id = useId()
  const chips = [
    ["all", "All", 0],
    ["failed", "Failed", failed],
    ["running", "Running", running],
  ] as const
  return (
    <fieldset className="e-chips">
      <legend className="s-vh">Show</legend>
      {chips.map(([status, label, count]) => (
        <label key={status} className="e-chip">
          <input
            type="radio"
            name={`${id}-status`}
            checked={value.status === status}
            aria-label={count > 0 ? `${label}, ${count}` : undefined}
            onChange={() => onChange({ ...value, status })}
          />
          <span>
            {label}
            {count > 0 ? (
              <span className="e-count" data-tone={status} aria-hidden="true">
                {count}
              </span>
            ) : null}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

/** Which job: a quiet menu in the Runs card's header. */
export function JobPick({
  value,
  onChange,
}: {
  value: Filter
  onChange: (value: Filter) => void
}) {
  const id = useId()
  return (
    <>
      <label className="s-vh" htmlFor={`${id}-job`}>
        Job
      </label>
      <select
        id={`${id}-job`}
        className="e-select"
        value={value.job}
        onChange={(event) => onChange({ ...value, job: event.target.value })}
      >
        <option value="all">All jobs</option>
        {JOBS.map((job) => (
          <option key={job.id} value={job.id}>
            {job.name}
          </option>
        ))}
      </select>
    </>
  )
}

export function applyFilter(runs: Run[], filter: Filter): Run[] {
  return runs.filter((run) => {
    if (filter.job !== "all" && run.jobId !== filter.job) return false
    if (filter.status === "failed") return run.status === "failed"
    if (filter.status === "running")
      return run.status === "running" || run.status === "queued"
    return true
  })
}

/** The offline line: when the list was loaded, and what is off. */
export function OfflineNote({ what }: { what: string }) {
  return (
    <Note id={OFF_ID} icon="offline">
      Offline. Showing {what} as of {LOADED_AT}. Changes need a connection.
    </Note>
  )
}

/** A run's details (jobs.get). */
export function RunDetails({
  run,
  runs,
  offline,
  fromPush,
  back,
  onBack,
}: {
  run: Run
  runs: Runs
  offline: boolean
  fromPush: boolean
  back: string
  onBack: () => void
}) {
  const job = jobOf(run.jobId)
  const heading = useRef<HTMLHeadingElement>(null)
  const [copied, setCopied] = useState("")
  useEffect(() => {
    heading.current?.focus()
  }, [])
  const ended =
    run.took !== undefined &&
    (run.status === "done" ||
      run.status === "skipped" ||
      run.status === "failed")
  const dismissed = runs.dismissed.includes(run.id)
  return (
    <div className="a-col">
      <button type="button" className="a-back" onClick={onBack}>
        <UiIcon name="back" size={20} />
        {back}
      </button>
      {fromPush ? (
        <Note icon="bell">
          Opened from the &ldquo;job failed&rdquo; notification.
        </Note>
      ) : null}
      <section className="s-block s-frost a-card" aria-labelledby="e-run-h">
        <div className="a-card-head">
          <h2
            className="t-head a-card-title"
            id="e-run-h"
            ref={heading}
            tabIndex={-1}
          >
            {job.name}
          </h2>
        </div>
        <p className="e-state" data-status={run.status}>
          <StatusIcon status={run.status} />
          <span className="t-body">{runLine(run, runs.elapsed)}</span>
        </p>
        {run.status === "failed" && !dismissed ? (
          <div className="e-acts">
            <Act
              off={offline}
              className="s-btn s-btn-main"
              onClick={() => runs.retry(run.id)}
            >
              <UiIcon name="retry" size={20} />
              Retry
            </Act>
            <Act off={offline} onClick={() => runs.dismiss(run.id)}>
              Dismiss
            </Act>
          </div>
        ) : null}
        <dl className="e-facts">
          <div>
            <dt className="t-meta">Started</dt>
            <dd>{stamp(run.at)}</dd>
          </div>
          {ended ? (
            <div>
              <dt className="t-meta">Ended</dt>
              <dd>{stamp(run.at, run.took)}</dd>
            </div>
          ) : null}
          {run.took !== undefined ? (
            <div>
              <dt className="t-meta">Took</dt>
              <dd>{duration(run.took)}</dd>
            </div>
          ) : null}
          <div>
            <dt className="t-meta">Attempts</dt>
            <dd>
              {run.attempt} of {run.maxAttempts}
            </dd>
          </div>
          {run.errorCode ? (
            <div>
              <dt className="t-meta">Error</dt>
              <dd>
                <span className="f-id">{run.errorCode}</span>
                <br />
                {run.errorText}
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="t-meta">Job</dt>
            <dd>
              <span className="f-id">{job.id}</span> · {job.every}
            </dd>
          </div>
          <div>
            <dt className="t-meta">Run id</dt>
            <dd className="e-copy">
              <span className="f-id">{run.id}</span>
              <button
                type="button"
                className="s-btn s-btn-quiet"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(run.id)
                    .then(() => setCopied("Run id copied."))
                    .catch(() => setCopied("Couldn’t copy. Select it instead."))
                }}
              >
                <UiIcon name="copy" size={20} />
                Copy
              </button>
            </dd>
          </div>
        </dl>
        <p className="t-meta">
          What the job was given isn&rsquo;t stored, only a fingerprint of it,
          so no lead details show here.
        </p>
        <output className="t-meta">{copied}</output>
      </section>
    </div>
  )
}

/** "1 new run · Show" when a run arrives while you're scrolled down. */
export function Incoming({ runs }: { runs: Runs }) {
  if (!runs.incoming) return null
  return (
    <button
      type="button"
      className="e-incoming s-btn s-btn-main"
      onClick={runs.showIncoming}
    >
      1 new run · Show
    </button>
  )
}
