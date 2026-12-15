// DN-12 run 4: made-up jobs, runs and spend for the Jobs and Costs pages.
// Shapes follow SPEC-foundation C3 (job_runs) and C4 (spend.summary).
// Job ids come from CAPABILITY-MAP.md; every amount and count is invented.
// "Now" is fixed (the frame's 14:05Z), so nothing reads the clock in render.

export type RunStatus =
  | "queued"
  | "running"
  | "waiting"
  | "done"
  | "skipped"
  | "failed"

export type Job = {
  id: string
  name: string
  /** When it runs, in words. */
  every: string
  /** The next scheduled start, or how it starts. */
  next: string
}

export type Run = {
  id: string
  jobId: string
  status: RunStatus
  /** Minutes before now that it started (or was queued). */
  at: number
  /** Seconds it took, once ended. */
  took?: number
  attempt: number
  maxAttempts: number
  summary?: string
  errorCode?: string
  errorText?: string
  /** Waiting runs: minutes until the next attempt. */
  retryIn?: number
}

export const JOBS: Job[] = [
  {
    id: "inbox.fetch",
    name: "Check for replies",
    every: "Every 15 min",
    next: "14:15",
  },
  {
    id: "outreach.send-due",
    name: "Send approved emails",
    every: "Every 15 min, in your send window",
    next: "14:15",
  },
  {
    id: "audit.run",
    name: "Audit a site",
    every: "When a new lead arrives",
    next: "When a lead arrives",
  },
  {
    id: "sources-jobs.fetch-boards",
    name: "Check job boards",
    every: "Every hour",
    next: "15:00",
  },
  {
    id: "foundation.spend-reconcile",
    name: "Check AI costs with OpenRouter",
    every: "Every night at 02:00",
    next: "Tomorrow 02:00",
  },
  {
    id: "sources-places.import-month",
    name: "Find new places",
    every: "Monthly, on the 1st at 03:00",
    next: "1 Jan 03:00",
  },
]

export function jobOf(id: string): Job {
  const job = JOBS.find((item) => item.id === id)
  if (!job) throw new Error(`Unknown job ${id}`)
  return job
}

/** The run ids use the UUIDv7 shape, made up. */
function runId(n: number) {
  return `0193c5a1-${String(1000 + n)}-7c2e-9d41-6f0a3b8e2c${String(10 + n)}`
}

const DAY = 24 * 60

export const RUNS: Run[] = [
  {
    id: runId(1),
    jobId: "audit.run",
    status: "queued",
    at: 0,
    attempt: 0,
    maxAttempts: 3,
    summary: "Waits for a free slot",
  },
  {
    id: runId(2),
    jobId: "audit.run",
    status: "running",
    at: 1,
    attempt: 2,
    maxAttempts: 5,
  },
  {
    id: runId(3),
    jobId: "inbox.fetch",
    status: "done",
    at: 5,
    took: 4,
    attempt: 1,
    maxAttempts: 3,
    summary: "2 new replies",
  },
  {
    id: runId(4),
    jobId: "outreach.send-due",
    status: "done",
    at: 5,
    took: 11,
    attempt: 1,
    maxAttempts: 3,
    summary: "3 emails sent",
  },
  {
    id: runId(5),
    jobId: "audit.run",
    status: "waiting",
    at: 9,
    attempt: 2,
    maxAttempts: 3,
    retryIn: 5,
    errorCode: "UPSTREAM_TIMEOUT",
    errorText: "The site took too long to answer",
  },
  {
    id: runId(6),
    jobId: "inbox.fetch",
    status: "skipped",
    at: 20,
    took: 2,
    attempt: 1,
    maxAttempts: 3,
    summary: "Nothing new",
  },
  {
    id: runId(7),
    jobId: "sources-jobs.fetch-boards",
    status: "failed",
    at: 65,
    took: 152,
    attempt: 5,
    maxAttempts: 5,
    errorCode: "UPSTREAM_TIMEOUT",
    errorText: "Himalayas didn't answer within 30 s",
  },
  {
    id: runId(8),
    jobId: "audit.run",
    status: "done",
    at: 70,
    took: 48,
    attempt: 1,
    maxAttempts: 3,
    summary: "Audit finished · 7 findings",
  },
  {
    id: runId(9),
    jobId: "sources-jobs.fetch-boards",
    status: "done",
    at: 125,
    took: 31,
    attempt: 1,
    maxAttempts: 5,
    summary: "12 new posts, 4 already known",
  },
  {
    id: runId(10),
    jobId: "outreach.send-due",
    status: "skipped",
    at: 140,
    took: 1,
    attempt: 1,
    maxAttempts: 3,
    summary: "Nothing approved to send",
  },
  {
    id: runId(11),
    jobId: "foundation.spend-reconcile",
    status: "done",
    at: 725,
    took: 9,
    attempt: 1,
    maxAttempts: 3,
    summary: "2 calls settled, $0.31 back",
  },
  {
    id: runId(12),
    jobId: "audit.run",
    status: "failed",
    at: 805 + 60,
    took: 64,
    attempt: 3,
    maxAttempts: 3,
    errorCode: "INVALID_OUTPUT",
    errorText: "The AI's answer didn't match the audit format",
  },
  {
    id: runId(13),
    jobId: "sources-jobs.fetch-boards",
    status: "done",
    at: 905 + 60,
    took: 28,
    attempt: 1,
    maxAttempts: 5,
    summary: "9 new posts, 6 already known",
  },
  {
    id: runId(14),
    jobId: "audit.run",
    status: "done",
    at: 980 + 60,
    took: 52,
    attempt: 1,
    maxAttempts: 3,
    summary: "Audit finished · 4 findings",
  },
  {
    id: runId(15),
    jobId: "outreach.send-due",
    status: "done",
    at: 1100 + 60,
    took: 14,
    attempt: 1,
    maxAttempts: 3,
    summary: "5 emails sent",
  },
  {
    id: runId(16),
    jobId: "inbox.fetch",
    status: "done",
    at: 1180 + 60,
    took: 3,
    attempt: 1,
    maxAttempts: 3,
    summary: "1 new reply",
  },
  {
    id: runId(17),
    jobId: "foundation.spend-reconcile",
    status: "done",
    at: DAY + 725,
    took: 8,
    attempt: 1,
    maxAttempts: 3,
    summary: "Nothing to settle",
  },
  {
    id: runId(18),
    jobId: "sources-jobs.fetch-boards",
    status: "done",
    at: DAY + 905,
    took: 33,
    attempt: 1,
    maxAttempts: 5,
    summary: "14 new posts, 2 already known",
  },
  {
    id: runId(19),
    jobId: "audit.run",
    status: "done",
    at: DAY + 1010,
    took: 45,
    attempt: 2,
    maxAttempts: 3,
    summary: "Audit finished · 9 findings",
  },
  {
    // Older than 14 days: kept only because it is this job's latest run.
    id: runId(20),
    jobId: "sources-places.import-month",
    status: "done",
    at: 14 * DAY + 665,
    took: 412,
    attempt: 1,
    maxAttempts: 3,
    summary: "41 new places, 3 already known",
  },
]

/** The run a "job failed" push opens. */
export const PUSHED_RUN = runId(7)

/** A run that starts while the page is open (the live state). */
export const LIVE_RUN: Run = {
  id: runId(21),
  jobId: "inbox.fetch",
  status: "running",
  at: 0,
  attempt: 1,
  maxAttempts: 3,
}

export const KEPT_DAYS = 14
/** Runs on the first page; "Show more" loads the rest. */
export const PAGE_SIZE = 12

// Spend (C4), in cents.

export type Service = {
  id: "openrouter" | "browser-run" | "email" | "neon"
  name: string
  cents: number
}
export type Task = {
  id: string
  name: string
  calls: number
  cents: number
}
export type Month = {
  id: string
  label: string
  capCents: number
  spentCents: number
  heldCents: number
  /** Calls that timed out: their full reservation counts until the nightly
   *  check with OpenRouter. Part of spentCents. */
  unknownCents: number
  services: Service[]
  tasks: Task[]
  /** Spend per day so far (day 1 first). */
  days: number[]
  /** Days in the month. */
  length: number
  /** Results bought: sites audited, first emails drafted. */
  audited: number
  drafted: number
  current: boolean
}

const DECEMBER_TASKS: Task[] = [
  {
    id: "audit.review-ui",
    name: "Review a site's design",
    calls: 64,
    cents: 576,
  },
  {
    id: "outreach.draft-first-email",
    name: "Draft a first email",
    calls: 112,
    cents: 448,
  },
  { id: "audit.ai-slop", name: "Spot AI-written pages", calls: 64, cents: 384 },
  { id: "outreach.draft-reply", name: "Draft a reply", calls: 18, cents: 272 },
  { id: "inbox.classify", name: "Sort replies", calls: 210, cents: 210 },
]

export const DECEMBER: Month = {
  id: "2026-12",
  label: "December 2026",
  capCents: 6000,
  spentCents: 2340,
  heldCents: 120,
  unknownCents: 80,
  services: [
    { id: "openrouter", name: "AI (OpenRouter)", cents: 1890 },
    { id: "browser-run", name: "Browser runs", cents: 310 },
    { id: "email", name: "Email", cents: 90 },
    { id: "neon", name: "Database", cents: 50 },
  ],
  tasks: DECEMBER_TASKS,
  days: [88, 132, 171, 140, 96, 64, 188, 205, 162, 149, 210, 98, 77, 219, 341],
  length: 31,
  audited: 64,
  drafted: 112,
  current: true,
}

export const NOVEMBER: Month = {
  id: "2026-11",
  label: "November 2026",
  capCents: 6000,
  spentCents: 4112,
  heldCents: 0,
  unknownCents: 0,
  services: [
    { id: "openrouter", name: "AI (OpenRouter)", cents: 3304 },
    { id: "browser-run", name: "Browser runs", cents: 586 },
    { id: "email", name: "Email", cents: 152 },
    { id: "neon", name: "Database", cents: 70 },
  ],
  tasks: [
    {
      id: "audit.review-ui",
      name: "Review a site's design",
      calls: 118,
      cents: 1062,
    },
    {
      id: "outreach.draft-first-email",
      name: "Draft a first email",
      calls: 196,
      cents: 784,
    },
    {
      id: "audit.ai-slop",
      name: "Spot AI-written pages",
      calls: 118,
      cents: 708,
    },
    {
      id: "outreach.draft-reply",
      name: "Draft a reply",
      calls: 30,
      cents: 450,
    },
    { id: "inbox.classify", name: "Sort replies", calls: 300, cents: 300 },
  ],
  days: [],
  length: 30,
  audited: 118,
  drafted: 196,
  current: false,
}

/** The same month, near the cap (82%). */
export const NEAR: Month = {
  ...DECEMBER,
  spentCents: 4920,
  services: [
    { id: "openrouter", name: "AI (OpenRouter)", cents: 4210 },
    { id: "browser-run", name: "Browser runs", cents: 520 },
    { id: "email", name: "Email", cents: 130 },
    { id: "neon", name: "Database", cents: 60 },
  ],
  days: [
    188, 262, 341, 280, 196, 164, 388, 405, 362, 349, 410, 298, 277, 419, 541,
  ],
  audited: 131,
  drafted: 230,
}

/** At the cap: AI paused. */
export const REACHED: Month = {
  ...NEAR,
  spentCents: 6000,
  heldCents: 0,
  services: [
    { id: "openrouter", name: "AI (OpenRouter)", cents: 5180 },
    { id: "browser-run", name: "Browser runs", cents: 610 },
    { id: "email", name: "Email", cents: 150 },
    { id: "neon", name: "Database", cents: 60 },
  ],
  days: [
    238, 312, 391, 330, 246, 214, 438, 455, 412, 399, 460, 348, 327, 469, 961,
  ],
  audited: 160,
  drafted: 281,
}

/** No cap set: the fallback is $0, so every AI call is refused. */
export const NO_CAP: Month = {
  ...DECEMBER,
  capCents: 0,
  spentCents: 360,
  heldCents: 0,
  unknownCents: 0,
  services: [
    { id: "openrouter", name: "AI (OpenRouter)", cents: 0 },
    { id: "browser-run", name: "Browser runs", cents: 220 },
    { id: "email", name: "Email", cents: 90 },
    { id: "neon", name: "Database", cents: 50 },
  ],
  tasks: DECEMBER_TASKS.map((task) => ({ ...task, calls: 0, cents: 0 })),
  days: [30, 22, 28, 18, 24, 20, 26, 22, 25, 19, 30, 23, 21, 27, 25],
  audited: 0,
  drafted: 0,
}

/** The cap the "other device" saved (the conflict state). */
export const THEIR_CAP = 8000
/** Today, in the current month. */
export const TODAY = 15

// Formatting.

/** "$23.40", "4¢", "$1,200". */
export function money(cents: number): string {
  if (cents > 0 && cents < 100) return `${cents}¢`
  const dollars = cents / 100
  const whole = Number.isInteger(dollars)
  return `$${dollars.toLocaleString("en-US", {
    minimumFractionDigits: whole && cents >= 10000 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

/** Whole dollars for the cap ("$60"). */
export function dollars(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`
}

/** "40 s", "1 min 12 s", "6 min 52 s". */
export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  const min = Math.floor(seconds / 60)
  const sec = seconds % 60
  return sec ? `${min} min ${sec} s` : `${min} min`
}

const NOW_MIN = 14 * 60 + 5

function clock(minuteOfDay: number) {
  const m = ((minuteOfDay % DAY) + DAY) % DAY
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`
}

/** The time of day a run started, "13:00" (UTC). */
export function clockAt(minutesAgo: number): string {
  return clock(NOW_MIN - minutesAgo)
}

/** Which day a run belongs to, for the list's group headings. */
export function dayOf(minutesAgo: number): string {
  const start = NOW_MIN - minutesAgo
  if (start >= 0) return "Today"
  if (start >= -DAY) return "Yesterday"
  const daysBack = Math.ceil(-start / DAY)
  return `${TODAY - daysBack} December`
}

/** When a run started: "5 min ago" under an hour, else the time of day
 *  ("Yesterday 18:40" outside today). */
export function startedAt(minutesAgo: number): string {
  if (minutesAgo < 1) return "Just now"
  if (minutesAgo < 60) return `${minutesAgo} min ago`
  const time = clock(NOW_MIN - minutesAgo)
  const day = dayOf(minutesAgo)
  return day === "Today" ? time : `${day} ${time}`
}

/** A full timestamp for the details, in UTC with Z. */
export function stamp(minutesAgo: number, plusSeconds = 0): string {
  const total = NOW_MIN * 60 - minutesAgo * 60 + plusSeconds
  const dayShift = Math.floor(total / (DAY * 60))
  const inDay = total - dayShift * DAY * 60
  const hh = String(Math.floor(inDay / 3600)).padStart(2, "0")
  const mm = String(Math.floor((inDay % 3600) / 60)).padStart(2, "0")
  const ss = String(inDay % 60).padStart(2, "0")
  const date = String(TODAY + dayShift).padStart(2, "0")
  return `2026-12-${date} ${hh}:${mm}:${ss}Z`
}

export const LOADED_AT = "14:02"
