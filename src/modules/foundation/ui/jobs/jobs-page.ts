// The runs of the background jobs (DN-21): the list, or one of them, kept up
// to date while something runs, and what can be done about a failed one.
import { signInFor } from "#/lib/sign-in-page"
import type { JobRun, JobsOverview } from "../../contract"
import { tooManyTries, type Refused } from "../auth-call"
import { connection } from "../connection"
import { type PageHost, watchPage } from "../page-watch"
import { callApi, type Got } from "../rpc-call"

type RunId = JobRun["runId"]
export type Only = "all" | "needs-you" | "unfinished"
export type Filter = { only: Only; jobId: string }

export type JobsState = Filter & {
  /** Null until they are here, newest first. */
  runs: JobRun[] | null
  overview: JobsOverview | null
  /** When they came: what "ago" counts from. */
  at: number
  /** When they came to the device, if they were read from there. */
  keptAt: number | null
  /** They didn't come. */
  failed: boolean
  /** The one run that was asked for isn't there. */
  missing: boolean
  /** The runs are those of the filter before. */
  stale: boolean
  offline: boolean
  /** There are older ones. */
  nextCursor: string | null
  /** On its way to our server: a button's id. */
  busy: string | null
  /** What came of it. `problem`: it is still to be seen, by that run, or
   *  without one, at the end of the list. */
  said: { text: string; problem?: { runId: string | null } } | null
  /** New runs above what you see. */
  unseen: number
  /** Where the focus goes: a new object each time it has to go there. */
  focus: { field: string } | null
}

const START: JobsState = {
  only: "all",
  jobId: "",
  runs: null,
  overview: null,
  at: 0,
  keptAt: null,
  failed: false,
  missing: false,
  stale: false,
  offline: false,
  nextCursor: null,
  busy: null,
  said: null,
  unseen: 0,
  focus: null,
}

export const RUNS_TITLE = "runs-title"
export const TRY_AGAIN = "load-again"
export const MORE = "load-more"
export const idOf = {
  row: (id: string) => `run-${id}`,
  retry: (id: string) => `retry-${id}`,
  dismiss: (id: string) => `dismiss-${id}`,
}

/** Anything can stand in the address: our server needn't hear of it. */
const IS_ID = /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/
const PAGE = 25
const MOST = 100
/** While something waits or runs. */
export const LOOK_EVERY_MS = 5_000

const isUnfinished = ({ status }: JobRun) =>
  status === "queued" || status === "running"

/** When there may be something new. */
function untilNextLook(runs: JobRun[], overview: JobsOverview) {
  const shown = runs.filter(isUnfinished)
  // The overview may be a moment newer than the runs: then ask again.
  const isBehind =
    shown.length > overview.unfinished ||
    shown.some(({ status }) => status === "running")
  return isBehind ? LOOK_EVERY_MS : Math.max(LOOK_EVERY_MS, overview.quietForMs)
}

/** From here on a new run on top wouldn't be seen. */
const DOWN = 120

const isOlder = (run: JobRun, than: JobRun) => {
  const [a, b] = [run.createdAt.getTime(), than.createdAt.getTime()]
  return a < b || (a === b && run.runId < than.runId)
}

function words(no: Refused): string {
  switch (no.kind) {
    case "conflict":
      return "This run already started again, from another device."
    case "missing":
      return "This run isn’t kept any more."
    case "limited":
      return tooManyTries(Math.ceil(no.seconds / 60))
    default:
      return "That didn’t go through. Try again."
  }
}

export type JobsPage = ReturnType<typeof jobsPage>

type Changed = { currentTarget: { value: string } }

type Host = PageHost & {
  scrollY?: number
  scrollTo?: (options: { top: number }) => void
}

export function jobsPage({
  runId,
  from,
  api = callApi,
  isKept = false,
}: {
  /** Only this one. */
  runId?: string
  /** The list it was opened from: it knows it already. */
  from?: { state: () => JobsState }
  api?: typeof callApi
  /** Its last answers are kept on the device (kept.ts): there is something to
   *  ask for without a connection. */
  isKept?: boolean
} = {}) {
  const known = from?.state()
  const opened = known?.runs?.find((run) => run.runId === runId)
  let state: JobsState = opened
    ? {
        ...START,
        runs: [opened],
        overview: known?.overview ?? null,
        at: known?.at ?? 0,
        keptAt: known?.keptAt ?? null,
      }
    : START
  let host: Host | undefined
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Runs you did something about stay in sight, whatever the filter says. */
  const touched = new Set<string>()
  const listeners = new Set<() => void>()
  const set = (next: Partial<JobsState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  /** Nobody is signed in any more: the same way out as session-watch.ts. */
  function leave() {
    loads += 1
    const { pathname = "/", search = "" } = host?.location ?? {}
    host?.location.replace(signInFor(`${pathname}${search}`, "signed-out"))
  }

  const readOne = async (id: string): Promise<Got<JobRun> | Refused> =>
    IS_ID.test(id)
      ? api((ours) => ours.jobs.get({ runId: id as RunId }))
      : { kind: "missing" }

  const readList = (page: { limit: number; cursor?: string }) =>
    api((ours) =>
      ours.jobs.list({
        ...page,
        ...(state.only !== "all" && { only: state.only }),
        ...(state.jobId && { jobId: state.jobId }),
      })
    )

  type Shown = Pick<JobsState, "runs" | "nextCursor">

  /** The newest runs, in front of the older ones that are there already. */
  async function readRuns(): Promise<Got<Shown> | Refused> {
    if (runId !== undefined) {
      const one = await readOne(runId)
      return one.kind === "done"
        ? { kind: "done", value: { runs: [one.value], nextCursor: null } }
        : one
    }
    const old = state.stale ? [] : (state.runs ?? [])
    const got = await readList({
      limit: Math.min(MOST, Math.max(PAGE, old.length)),
    })
    if (got.kind !== "done") return got
    const { items, nextCursor } = got.value
    const fresh = new Set<string>(items.map((run) => run.runId))
    const last = items.at(-1)
    // Only if nothing can be missing in between.
    const joins = nextCursor && old.some((run) => fresh.has(run.runId))
    const older = joins && last ? old.filter((run) => isOlder(run, last)) : []
    const kept = await Promise.all(
      old
        .filter(
          (run) =>
            !fresh.has(run.runId) &&
            (touched.has(run.runId) || older.includes(run))
        )
        .map(async (run) => {
          if (!touched.has(run.runId) && !isUnfinished(run)) return run
          const now = await readOne(run.runId)
          return now.kind === "done" ? now.value : run
        })
    )
    const runs = [...items, ...kept]
    runs.sort((a, b) => (isOlder(a, b) ? 1 : -1))
    return {
      kind: "done",
      value: { runs, nextCursor: older.length ? state.nextCursor : nextCursor },
    }
  }

  const isDown = () => (host?.scrollY ?? 0) > DOWN

  /** How many of these are new, above what is on the screen. */
  function above(runs: JobRun[] | null): number {
    const top = state.runs?.[0]
    if (!isDown() || state.stale || !top) return 0
    const at = runs?.findIndex((run) => run.runId === top.runId) ?? 0
    return state.unseen + Math.max(0, at)
  }

  /** Whether they came. */
  async function load(): Promise<boolean> {
    const mine = ++loads
    clearTimeout(timer)
    set({ failed: false })
    let keptAt: number | null = null
    const [overview, runs] = await Promise.all([
      api((ours) => ours.jobs.overview()),
      // Their own time: the overview may come from our server after them.
      readRuns().finally(() => (keptAt = connection.asOf())),
    ])
    // Another one takes over.
    if (mine !== loads) return true
    if ([overview.kind, runs.kind].includes("signed-out")) {
      leave()
      return true
    }
    if (overview.kind === "done" && runs.kind === "done") {
      set({
        ...runs.value,
        overview: overview.value,
        at: Date.now(),
        keptAt,
        stale: false,
        missing: false,
        unseen: above(runs.value.runs),
      })
      const wait = untilNextLook(runs.value.runs ?? [], overview.value)
      timer = setTimeout(() => void look(), wait)
      return true
    }
    if (runs.kind === "missing") {
      set({ missing: true, runs: null })
      return true
    }
    // What is there already stays, unless it answers another question.
    if (state.runs === null || state.stale)
      set({ failed: true, runs: null, stale: false })
    else timer = setTimeout(() => void look(), LOOK_EVERY_MS)
    return false
  }

  /** Not while nobody looks: a database that is asked never sleeps. */
  async function look(): Promise<boolean> {
    const seen = host?.document.visibilityState === "visible"
    const isAway = state.offline && !(isKept && state.runs === null)
    return !seen || isAway || state.busy !== null || load()
  }

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    set({ failed: false, focus: { field: RUNS_TITLE } })
    await load()
    if (state.failed) set({ focus: { field: TRY_AGAIN } })
  }

  async function show(filter: Partial<Filter>) {
    if (state.busy !== null || state.offline) return
    touched.clear()
    set({ ...filter, stale: state.runs !== null, said: null, unseen: 0 })
    await load()
  }

  /** The button goes with the last filter: the focus can't stay. */
  async function clearFilter() {
    set({ focus: { field: RUNS_TITLE } })
    await show({ only: "all", jobId: "" })
  }

  /** To the new runs on top. */
  function showNew() {
    set({ unseen: 0, focus: { field: RUNS_TITLE } })
    host?.scrollTo?.({ top: 0 })
  }

  /** Where a run is named. */
  const rowOf = (id: string) =>
    runId === undefined ? idOf.row(id) : RUNS_TITLE

  /** One thing at a time; then what is shown is asked for again. */
  async function act<T>(
    button: string,
    about: string | null,
    work: () => Promise<Got<T> | Refused>,
    done: (value: T) => Partial<JobsState>
  ) {
    if (state.busy !== null || state.offline || state.stale) return
    if (about) touched.add(about)
    // A list that was asked for before this would come too late.
    loads += 1
    clearTimeout(timer)
    set({ busy: button, said: null, focus: null })
    const answer = await work()
    set({ busy: null })
    // You left: for the next time there is a new look.
    if (!host) return
    if (answer.kind === "signed-out") return leave()
    if (answer.kind === "done") set(done(answer.value))
    else {
      set({ said: { text: words(answer), problem: { runId: about } } })
      // Its button may go with the next look.
      if (about && ["conflict", "missing"].includes(answer.kind))
        set({ focus: { field: rowOf(about) } })
    }
    await load()
  }

  const showMore = () =>
    act(
      MORE,
      null,
      () => readList({ limit: PAGE, cursor: state.nextCursor ?? "" }),
      ({ items, nextCursor }) => {
        const there = new Set(state.runs?.map((run) => run.runId))
        const next = items.filter((run) => !there.has(run.runId))
        const [first] = next
        return {
          runs: [...(state.runs ?? []), ...next],
          nextCursor,
          // The button may be gone, and the new ones are what you wanted.
          focus: first ? { field: idOf.row(first.runId) } : null,
        }
      }
    )

  /** The run as it is now, in its place. */
  const inPlace = (run: JobRun) => ({
    runs:
      state.runs?.map((one) => (one.runId === run.runId ? run : one)) ?? null,
  })

  const retry = (id: string) =>
    act(
      idOf.retry(id),
      id,
      () => api((ours) => ours.jobs.retry({ runId: id as RunId })),
      (run) => ({
        ...inPlace(run),
        said: { text: `${run.title} is queued again.` },
        focus: { field: rowOf(id) },
      })
    )

  const dismiss = (id: string, isDismissed: boolean) =>
    act(
      idOf.dismiss(id),
      id,
      () =>
        api((ours) => ours.jobs.dismiss({ runId: id as RunId, isDismissed })),
      // The button stays, with its other word: so does the focus.
      (run) => ({
        ...inPlace(run),
        said: {
          text: isDismissed
            ? `${run.title} dismissed.`
            : `${run.title} needs you again.`,
        },
      })
    )

  /** What the buttons and fields do. Their value: the run's id, or the filter
   *  they stand for. */
  const on = {
    tryAgain: () => void tryAgain(),
    clearFilter: () => void clearFilter(),
    showMore: () => void showMore(),
    chip: ({ currentTarget }: Changed) =>
      void show({ only: currentTarget.value as Only }),
    job: ({ currentTarget }: Changed) =>
      void show({ jobId: currentTarget.value }),
    retry: ({ currentTarget }: Changed) => void retry(currentTarget.value),
    dismiss: ({ currentTarget }: Changed) =>
      void dismiss(currentTarget.value, true),
    undo: ({ currentTarget }: Changed) =>
      void dismiss(currentTarget.value, false),
    copy: ({ currentTarget }: Changed) => void copy(currentTarget.value),
  }

  /** The id of a run, to look for in the log. */
  async function copy(
    text: string,
    clipboard: Pick<Clipboard, "writeText"> = navigator.clipboard
  ) {
    set({ said: null })
    try {
      await clipboard.writeText(text)
      set({ said: { text: "Run id copied." } })
    } catch {
      const text = "Couldn’t copy it. Select it instead."
      set({ said: { text, problem: { runId: runId ?? null } } })
    }
  }

  function watch(on: Host) {
    host = on
    const stop = watchPage(on, {
      offline: (offline) => set({ offline }),
      look,
    })
    const scrolled = () => {
      if (state.unseen > 0 && !isDown()) set({ unseen: 0 })
    }
    on.addEventListener("scroll", scrolled)
    return () => {
      stop()
      host = undefined
      on.removeEventListener("scroll", scrolled)
      clearTimeout(timer)
      // What still comes is for nobody. The list itself stays, for when you
      // come back to it; what was said and done is over.
      loads += 1
      touched.clear()
      set({ said: null, unseen: 0, focus: null, failed: false })
    }
  }

  return {
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    watch,
    on,
    tryAgain,
    show,
    clearFilter,
    showNew,
    showMore,
    retry,
    dismiss,
    copy,
  }
}

/** The list keeps its runs while you look at one of them, and its place. */
export const listPage = jobsPage({ isKept: true })
