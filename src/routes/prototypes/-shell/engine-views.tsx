// DN-12 run 4: the three answers to "is the engine OK?".
//   1 Feed     every run, newest first; Costs: the cap meter, then breakdowns
//   2 Per job  one row per job with its health; Costs: the month-to-date chart
//   3 Engine   one page: needs you, running now, next up, money left; the
//              full lists one tap deeper
import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  Card,
  LoadFailed,
  Loading,
  Note,
  useOnline,
  useWide,
} from "./account-ui"
import {
  ByService,
  ByTask,
  CapCard,
  MonthPick,
  PerResult,
  SpendChart,
  useSpend,
  type CostsState,
} from "./costs"
import {
  JOBS,
  PUSHED_RUN,
  RUNS,
  dayOf,
  dollars,
  jobOf,
  money,
  stamp,
  startedAt,
  type Run,
} from "./engine-data"
import { UiIcon } from "./icons"
import { useSubPage } from "./subpage"
import {
  Act,
  JobPick,
  StatusChips,
  Incoming,
  NeedsYou,
  NextUp,
  OfflineNote,
  RunDetails,
  RunList,
  RunRow,
  StatusIcon,
  applyFilter,
  runLine,
  useRuns,
  type Filter,
  type JobsState,
  type Runs,
} from "./jobs"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./parts"

export type Variant = "feed" | "perjob" | "engine"
export type EnginePageId = "jobs" | "run" | "costs" | "engine"

const LOAD_MS = 1200

/** Loading and load failed, the same for every page: Retry loads again. */
function usePhase(state: string) {
  const [phase, setPhase] = useState<"loading" | "error" | "ready">(
    state === "loading" ? "loading" : state === "error" ? "error" : "ready"
  )
  useEffect(() => {
    if (phase !== "loading") return
    const timer = setTimeout(() => setPhase("ready"), LOAD_MS)
    return () => clearTimeout(timer)
  }, [phase])
  return { phase, retry: () => setPhase("loading") }
}

/** Main column and, from 1024px, the side column. On the phone the side
 *  column's cards follow the main ones. */
function Layout({
  children,
  aside,
}: {
  children: ReactNode
  aside?: ReactNode
}) {
  const wide = useWide()
  return (
    <div className="s-content a-page">
      <div className="a-col">
        {children}
        {wide ? null : aside}
      </div>
      {aside && wide ? <aside className="a-aside">{aside}</aside> : null}
    </div>
  )
}

function runsState(state: string): JobsState {
  const known: JobsState[] = [
    "ready",
    "empty",
    "live",
    "noresults",
    "conflict",
    "offline",
  ]
  return known.find((item) => item === state) ?? "ready"
}
function spendState(state: string): CostsState {
  const known: CostsState[] = [
    "nocap",
    "near",
    "reached",
    "cap",
    "below",
    "conflict",
    "lastmonth",
    "offline",
  ]
  return known.find((item) => item === state) ?? "ready"
}
function startRun(page: EnginePageId, state: string): string | null {
  if (page !== "run") return null
  if (state === "done") return RUNS[7]?.id ?? null
  if (state === "running") return RUNS[1]?.id ?? null
  return PUSHED_RUN
}

export function EngineScreen({
  variant,
  page,
  state,
  onPage,
}: {
  variant: Variant
  page: EnginePageId
  state: string
  onPage: (page: EnginePageId) => void
}) {
  const offline = useOnline(state === "offline")
  const { phase, retry } = usePhase(state)
  const what =
    page === "costs" ? "Costs" : page === "engine" ? "Engine" : "Jobs"
  // The Engine version: Jobs and Costs sit one level below Engine.
  useSubPage(
    variant === "engine" && (page === "jobs" || page === "costs") ? what : null,
    "Engine",
    () => onPage("engine")
  )
  if (phase === "loading")
    return (
      <div className="s-content a-page">
        <div className="a-col">
          <Loading cards={3} />
        </div>
      </div>
    )
  if (phase === "error")
    return (
      <div className="s-content a-page">
        <div className="a-col">
          <LoadFailed what={what} onRetry={retry} />
        </div>
      </div>
    )
  if (page === "costs")
    return <CostsBody variant={variant} state={state} offline={offline} />
  return (
    <JobsBody
      variant={variant}
      page={page}
      state={state}
      offline={offline}
      onPage={onPage}
    />
  )
}

function JobsBody({
  variant,
  page,
  state,
  offline,
  onPage,
}: {
  variant: Variant
  page: EnginePageId
  state: string
  offline: boolean
  onPage: (page: EnginePageId) => void
}) {
  const runs = useRuns(runsState(state), offline)
  const [open, setOpen] = useState<string | null>(startRun(page, state))
  // Closing a run's details puts focus back on its row.
  const closed = useRef<string | null>(null)
  useEffect(() => {
    if (open !== null || !closed.current) return
    document
      .querySelector<HTMLElement>(`[data-run="${closed.current}"]`)
      ?.focus()
    closed.current = null
  }, [open])
  const openRun = (run: Run) => setOpen(run.id)
  const run = open ? runs.runs.find((item) => item.id === open) : undefined
  // Per job: a run opens from its job's page, which stays open under it,
  // so the run is named by its time and the way back is the job.
  const fromJob = variant === "perjob" && page !== "engine"
  const details = run ? (
    <div className="s-content a-page">
      <RunDetails
        run={run}
        runs={runs}
        offline={offline}
        fromPush={state === "push"}
        title={fromJob ? runTime(run) : jobOf(run.jobId).name}
        back={
          page === "engine"
            ? "Engine"
            : fromJob
              ? jobOf(run.jobId).name
              : "Jobs"
        }
        onBack={() => {
          closed.current = run.id
          setOpen(null)
        }}
      />
      <output className="s-vh">{runs.said}</output>
    </div>
  ) : null
  if (fromJob)
    return (
      <PerJob
        runs={runs}
        offline={offline}
        onOpen={openRun}
        startJob={run?.jobId ?? null}
        details={details}
      />
    )
  if (details) return details
  if (page === "engine")
    return (
      <EngineOverview
        runs={runs}
        state={state}
        offline={offline}
        onOpen={openRun}
        onPage={onPage}
      />
    )
  return <Feed runs={runs} state={state} offline={offline} onOpen={openRun} />
}

/** A run named by when it started: "Run, Today 13:00Z". */
function runTime(run: Run) {
  return `Run, ${dayOf(run.at)} ${stamp(run.at).slice(11, 16)}Z`
}

function NothingYet() {
  return (
    <Empty className="s-block s-frost s-empty-page">
      <EmptyHeader>
        <EmptyMedia>
          <UiIcon name="jobs" />
        </EmptyMedia>
        <EmptyTitle>Nothing has run yet</EmptyTitle>
        <EmptyDescription>
          Jobs start once a source is on. Check job boards then runs every hour,
          and Find new places on the 1st of each month.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** 1 Feed: every run, newest first, failed ones flagged above the list. */
function Feed({
  runs,
  state,
  offline,
  onOpen,
}: {
  runs: Runs
  state: string
  offline: boolean
  onOpen: (run: Run) => void
}) {
  const [filter, setFilter] = useState<Filter>(
    state === "noresults"
      ? { status: "failed", job: "sources-places.import-month" }
      : { status: "all", job: "all" }
  )
  const matching = applyFilter(runs.runs, filter)
  const visible = matching.slice(0, runs.shown)
  const failed = runs.failed.length
  const filtered = filter.status !== "all" || filter.job !== "all"
  return (
    <Layout aside={<NextUp />}>
      {offline ? <OfflineNote what="runs" /> : null}
      {runs.runs.length === 0 ? (
        <NothingYet />
      ) : (
        <>
          <StatusChips
            value={filter}
            onChange={setFilter}
            failed={failed}
            running={runs.runs.filter((run) => run.status === "running").length}
          />
          <Incoming runs={runs} />
          <Card
            id="e-runs"
            title="Runs"
            aside={<JobPick value={filter} onChange={setFilter} />}
          >
            {visible.length === 0 ? (
              <div className="e-none">
                <p className="t-body">
                  No {filter.status === "all" ? "" : `${filter.status} `}runs
                  {filter.job === "all"
                    ? ""
                    : ` for ${jobOf(filter.job).name}`}{" "}
                  in the last 14 days.
                </p>
                <button
                  type="button"
                  className="s-btn s-btn-quiet"
                  onClick={() => setFilter({ status: "all", job: "all" })}
                >
                  Clear filter
                </button>
              </div>
            ) : (
              <RunList runs={visible} elapsed={runs.elapsed} onOpen={onOpen} />
            )}
            {matching.length > visible.length ? (
              <button
                type="button"
                className="s-btn s-btn-quiet e-more"
                onClick={runs.showMore}
              >
                Show more
              </button>
            ) : null}
            {filtered && visible.length > 0 ? (
              <button
                type="button"
                className="a-link"
                onClick={() => setFilter({ status: "all", job: "all" })}
              >
                Clear filter
              </button>
            ) : null}
          </Card>
        </>
      )}
      <output className="s-vh">{runs.said}</output>
    </Layout>
  )
}

/** 2 Per job: one row per job; a job opens its own runs. */
function PerJob({
  runs,
  offline,
  onOpen,
  startJob,
  details,
}: {
  runs: Runs
  offline: boolean
  onOpen: (run: Run) => void
  /** The job of a run open on first load (from a notification). */
  startJob: string | null
  /** A run's details, shown over this job's page while open. */
  details: ReactNode
}) {
  const [jobId, setJobId] = useState<string | null>(startJob)
  const closed = useRef<string | null>(null)
  useEffect(() => {
    if (jobId !== null || !closed.current) return
    document
      .querySelector<HTMLElement>(`[data-job="${closed.current}"]`)
      ?.focus()
    closed.current = null
  }, [jobId])
  // A job's own page: "← Check job boards", back to the list of jobs.
  useSubPage(jobId ? jobOf(jobId).name : null, "Jobs", () => {
    closed.current = jobId
    setJobId(null)
  })
  if (details) return details
  if (runs.runs.length === 0)
    return (
      <Layout aside={<NextUp />}>
        <NothingYet />
      </Layout>
    )
  const health = JOBS.map((job) => {
    const own = runs.runs.filter((run) => run.jobId === job.id)
    const latest = own[0]
    const failures = own.filter(
      (run) => run.status === "failed" && !runs.dismissed.includes(run.id)
    ).length
    return { job, own, latest, failures }
  }).sort((a, b) => Number(b.failures > 0) - Number(a.failures > 0))

  const chosen = health.find((item) => item.job.id === jobId)
  if (chosen) {
    const { job, own, latest } = chosen
    return (
      <Layout aside={<NextUp />}>
        {offline ? <OfflineNote what="runs" /> : null}
        <Card id="e-job" title="Schedule">
          <dl className="e-split">
            <div>
              <dt className="t-meta">Runs</dt>
              <dd>{job.every}</dd>
            </div>
            <div>
              <dt className="t-meta">Next</dt>
              <dd>{job.next}</dd>
            </div>
          </dl>
          {latest &&
          latest.status === "failed" &&
          !runs.dismissed.includes(latest.id) ? (
            <>
              <Note icon="failed" tone="warn">
                The last run failed {startedAt(latest.at).toLowerCase()}:{" "}
                {latest.errorText}
              </Note>
              <div className="e-acts">
                <Act
                  off={offline}
                  className="s-btn s-btn-main"
                  onClick={() => runs.retry(latest.id)}
                >
                  <UiIcon name="retry" size={20} />
                  Retry
                </Act>
                <Act off={offline} onClick={() => runs.dismiss(latest.id)}>
                  Dismiss
                </Act>
              </div>
            </>
          ) : null}
        </Card>
        <Card id="e-job-runs" title="Its runs">
          {own.length === 0 ? (
            <p className="t-body">No runs in the last 14 days.</p>
          ) : (
            <RunList
              runs={own}
              elapsed={runs.elapsed}
              onOpen={onOpen}
              showJob={false}
            />
          )}
        </Card>
        <output className="s-vh">{runs.said}</output>
      </Layout>
    )
  }
  const failing = health.filter((item) => item.failures > 0).length
  return (
    <Layout aside={<NextUp />}>
      {offline ? <OfflineNote what="jobs" /> : null}
      <Card
        id="e-jobs"
        title={
          failing
            ? `${failing} of ${JOBS.length} jobs need you`
            : "All jobs running"
        }
      >
        <ul className="a-rows">
          {health.map(({ job, latest, failures }) => (
            <li key={job.id}>
              <button
                type="button"
                className="e-row"
                data-job={job.id}
                onClick={() => setJobId(job.id)}
              >
                <StatusIcon status={latest?.status ?? "queued"} />
                <span className="e-row-text">
                  <span className="a-strong">{job.name}</span>
                  <span className="t-meta e-line">
                    {latest
                      ? `Last: ${runLine(latest, runs.elapsed)}`
                      : "No runs yet"}
                  </span>
                  <span className="t-meta">
                    Next: {job.next}
                    {failures ? ` · ${failures} failed in 14 days` : ""}
                  </span>
                </span>
                {failures ? <span className="e-flag">Needs you</span> : null}
                <span className="e-go" aria-hidden="true">
                  <UiIcon name="chevron" size={20} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      <output className="s-vh">{runs.said}</output>
    </Layout>
  )
}

/** 3 Engine: one page that answers "is it OK?" and "what does it cost?". */
function EngineOverview({
  runs,
  state,
  offline,
  onOpen,
  onPage,
}: {
  runs: Runs
  state: string
  offline: boolean
  onOpen: (run: Run) => void
  onPage: (page: EnginePageId) => void
}) {
  const spend = useSpend(spendState(state), offline)
  const { month } = spend
  const active = runs.runs.filter((run) =>
    ["running", "queued", "waiting"].includes(run.status)
  )
  const failed = runs.failed.length
  const status =
    failed > 0
      ? `${failed === 1 ? "1 job needs" : `${failed} jobs need`} you`
      : runs.runs.length === 0
        ? "Nothing has run yet"
        : "All running"
  const spendLine =
    month.capCents === 0
      ? "AI off: no cap"
      : month.spentCents >= month.capCents
        ? "AI paused: cap reached"
        : `${money(month.spentCents)} of ${dollars(month.capCents)}`
  return (
    <Layout aside={<PerResult month={month} />}>
      {offline ? <OfflineNote what="the engine" /> : null}
      <section
        className="s-block s-frost a-card e-status-line"
        aria-label="Status"
      >
        <p className="e-status-big">
          <StatusIcon status={failed ? "failed" : "done"} />
          <span>{status}</span>
        </p>
        <p className="t-body">
          <span className="e-num">{spendLine}</span> this month
        </p>
      </section>
      {runs.runs.length === 0 ? (
        <NothingYet />
      ) : (
        <NeedsYou runs={runs} offline={offline} onOpen={onOpen} />
      )}
      {active.length > 0 ? (
        <Card id="e-now" title="Running now">
          <ul className="a-rows">
            {active.map((run) => (
              <RunRow
                key={run.id}
                run={run}
                elapsed={runs.elapsed}
                onOpen={onOpen}
              />
            ))}
          </ul>
          <button
            type="button"
            className="s-btn s-btn-quiet e-more"
            onClick={() => onPage("jobs")}
          >
            All runs
            <UiIcon name="chevron" size={20} />
          </button>
        </Card>
      ) : null}
      <CapCard
        spend={spend}
        offline={offline}
        title="Money this month"
        showForecast
      />
      <button
        type="button"
        className="s-btn s-btn-quiet e-more"
        onClick={() => onPage("costs")}
      >
        Costs by service and task
        <UiIcon name="chevron" size={20} />
      </button>
      <NextUp />
      <output className="s-vh">{runs.said}</output>
    </Layout>
  )
}

function CostsBody({
  variant,
  state,
  offline,
}: {
  variant: Variant
  state: string
  offline: boolean
}) {
  const spend = useSpend(spendState(state), offline)
  const { month } = spend
  const chart = variant === "perjob" && month.current && month.capCents > 0
  return (
    <Layout aside={<PerResult month={month} />}>
      {offline ? <OfflineNote what="spend" /> : null}
      <MonthPick spend={spend} />
      {chart ? <SpendChart month={month} /> : null}
      <CapCard spend={spend} offline={offline} showForecast={!chart} />
      <ByService month={month} />
      <ByTask month={month} />
    </Layout>
  )
}
