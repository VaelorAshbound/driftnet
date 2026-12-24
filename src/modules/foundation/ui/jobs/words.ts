// What the Jobs pages say about a run (docs/design/screens.md §4).
import type { JobRun, JobsOverview } from "../../contract"

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "42 s", "5 min", "3 h", "2 days" */
function span(ms: number): string {
  if (ms < MINUTE) return `${Math.max(1, Math.round(ms / SECOND))} s`
  if (ms < HOUR) return `${Math.round(ms / MINUTE)} min`
  if (ms < 2 * DAY) return `${Math.round(ms / HOUR)} h`
  return `${Math.round(ms / DAY)} days`
}

/** "2 min 5 s": how long it took. */
export function duration(ms: number): string {
  if (ms < SECOND) return "under 1 s"
  const seconds = Math.round(ms / SECOND)
  if (seconds < 60) return `${seconds} s`
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

/** "queued" has two faces: not started yet, and waiting to try again. */
export const faceOf = ({ status, attempt }: JobRun) =>
  status === "queued" && attempt > 0 ? "waiting" : status
export type Face = ReturnType<typeof faceOf>

const WORD: Record<Face, string> = {
  queued: "Queued",
  waiting: "Waiting",
  running: "Running",
  done: "Done",
  skipped: "Skipped",
  failed: "Failed",
}

const withText = (words: string, text: string | null) =>
  text ? `${words}: ${text}` : words

/** One line: the status in a word, and what it means. */
export function runLine(run: JobRun, now: number): string {
  const face = faceOf(run)
  const word = WORD[face]
  const attempts = `${run.attempt} of ${run.maxAttempts}`
  const wait = run.dueAt.getTime() - now
  switch (face) {
    case "running": {
      const since = now - (run.startedAt?.getTime() ?? now)
      return `${word} · attempt ${attempts} · started ${span(since)} ago`
    }
    case "waiting":
      return withText(
        wait > 0 ? `Tries again in ${span(wait)}` : "Tries again any moment",
        run.errorText
      )
    case "queued":
      return `${word} · ${wait > MINUTE ? `starts in ${span(wait)}` : "starts soon"}`
    case "failed":
      return withText(
        `${word} after ${attempts} ${run.maxAttempts === 1 ? "attempt" : "attempts"}`,
        run.errorText
      )
    default:
      return run.summary ? `${word} · ${run.summary}` : word
  }
}

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", options)

export const clock = (date: Date) =>
  format({ hour: "2-digit", minute: "2-digit" }).format(date)

/** "Today", "Tomorrow", "Monday 21 December" */
export function dayOf(date: Date, now: number): string {
  const day = date.toDateString()
  const named = { Yesterday: -1, Today: 0, Tomorrow: 1 }
  for (const [name, days] of Object.entries(named)) {
    const that = new Date(now)
    that.setDate(that.getDate() + days)
    if (day === that.toDateString()) return name
  }
  return format({ weekday: "long", day: "numeric", month: "long" })
    .format(date)
    .replace(",", "")
}

/** "Today, 14:02" */
export const moment = (date: Date, now: number) =>
  `${dayOf(date, now)}, ${clock(date)}`

export type Day = { day: string; runs: JobRun[] }

/** Newest first, as they come. */
export function byDay(runs: readonly JobRun[], now: number): Day[] {
  const days: Day[] = []
  for (const run of runs) {
    const day = dayOf(run.createdAt, now)
    const last = days.at(-1)
    if (last?.day === day) last.runs.push(run)
    else days.push({ day, runs: [run] })
  }
  return days
}

type JobSaid = JobsOverview["jobs"][number]

/** Those that run by themselves, soonest first. */
export const nextUp = (jobs: readonly JobSaid[]) =>
  jobs
    .flatMap(({ schedule, ...job }) =>
      schedule ? [{ ...job, ...schedule }] : []
    )
    .toSorted((a, b) => a.nextAt.getTime() - b.nextAt.getTime())

const EVERY = { hour: "Every hour", day: "Every day", month: "Every month" }

/** What there is to know about one run, by name. */
export function facts(
  run: JobRun,
  schedule: JobSaid["schedule"],
  now: number
): [string, string][] {
  const { createdAt, startedAt, endedAt, attempt, errorCode } = run
  const all: [string, string | null][] = [
    ["Queued", moment(createdAt, now)],
    ["Started", startedAt && moment(startedAt, now)],
    ["Ended", endedAt && moment(endedAt, now)],
    [
      "Took",
      startedAt && endedAt
        ? duration(endedAt.getTime() - startedAt.getTime())
        : null,
    ],
    ["Attempts", attempt > 0 ? `${attempt} of ${run.maxAttempts}` : null],
    ["Error code", errorCode],
    ["Runs", schedule ? EVERY[schedule.every] : "When something needs it"],
    ["Job", run.jobId],
  ]
  return all.flatMap(([name, value]) => (value ? [[name, value]] : []))
}

/** Why a filter shows no runs. */
export function none({
  only,
  jobId,
  overview,
}: {
  only: "all" | "needs-you" | "unfinished"
  jobId: string
  overview: JobsOverview | null
}): string {
  const job = overview?.jobs.find((one) => one.jobId === jobId)
  const of = job ? ` of ${job.title}` : ""
  if (only === "needs-you") return `No failed runs${of} need you.`
  if (only === "unfinished") return `Nothing${of} is running or waiting.`
  return `No runs${of} in the last 14 days.`
}
