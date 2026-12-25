// One run of a job, on a page of its own (docs/design/screens.md §4).
import { CopyIcon } from "@phosphor-icons/react"
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react"
import { Badge } from "#/components/ui/badge"
import { Button } from "#/components/ui/button"
import { Card, CardContent, CardHeader } from "#/components/ui/card"
import { LoadingStatus, Skeleton } from "#/components/ui/skeleton"
import type { JobRun } from "../../contract"
import { focusField } from "../form"
import {
  jobsPage,
  type JobsPage,
  type JobsState,
  listPage,
  RUNS_TITLE,
  TRY_AGAIN,
} from "./jobs-page"
import { Offline, RunActions, RunLine, Said, StatusIcon } from "./run-parts"
import { facts } from "./words"

export default function RunDetails({
  runId,
  page: given,
}: {
  runId: string
  page?: JobsPage
}) {
  const [page] = useState(
    () => given ?? jobsPage({ runId, from: listPage, isKept: true })
  )
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  const { runs, failed, missing, offline, focus } = state
  const run = runs?.[0]
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  return (
    <>
      <LoadingStatus>
        {run || failed || missing ? "" : "Loading the run"}
      </LoadingStatus>
      <Said said={state.said} />
      {offline ? <Offline what={run ? "the run" : null} state={state} /> : null}
      <section aria-labelledby={RUNS_TITLE}>
        <Card className="wrap-anywhere">
          <CardHeader>
            <h2
              id={RUNS_TITLE}
              tabIndex={-1}
              className="text-heading outline-none"
            >
              {run?.title ?? "This run"}
            </h2>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-4">
            {run ? <Facts {...{ run, page, state }} /> : null}
            {missing ? (
              <p role="alert">
                It isn’t kept any more. Runs are kept for two months.
              </p>
            ) : null}
            {failed ? (
              <>
                <p role="alert">The run didn’t load.</p>
                <Button
                  id={TRY_AGAIN}
                  type="button"
                  variant="secondary"
                  onClick={page.on.tryAgain}
                >
                  Try again
                </Button>
              </>
            ) : null}
            {run || missing || failed ? null : <Loading />}
          </CardContent>
        </Card>
      </section>
    </>
  )
}

function Facts({
  run,
  page,
  state,
}: {
  run: JobRun
  page: JobsPage
  state: JobsState
}) {
  const { said, overview, at } = state
  const job = overview?.jobs.find((one) => one.jobId === run.jobId)
  return (
    <>
      <div className="flex items-start gap-3 [&>svg]:size-6 [&>svg]:shrink-0">
        <StatusIcon run={run} />
        <p className="tabular-nums">
          <RunLine run={run} at={at} />
        </p>
      </div>
      {run.isDismissed ? <Badge variant="secondary">Dismissed</Badge> : null}
      <RunActions {...{ run, page, state }} />
      <dl className="flex w-full flex-col divide-y border-y">
        {facts(run, job?.schedule ?? null, at).map(([name, value]) => (
          <Fact key={name} name={name}>
            {value}
          </Fact>
        ))}
        <Fact name="Run id">
          <span className="text-meta break-all tabular-nums select-all">
            {run.runId}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="mt-2 flex w-fit"
            value={run.runId}
            onClick={page.on.copy}
          >
            <CopyIcon aria-hidden="true" />
            {said?.text === "Run id copied." ? "Copied" : "Copy"}
          </Button>
        </Fact>
      </dl>
    </>
  )
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 py-3">
    <dt className="w-24 shrink-0 text-muted-foreground">{name}</dt>
    <dd className="min-w-0 flex-1 basis-40">{children}</dd>
  </div>
)

const Loading = () => (
  <>
    <Skeleton className="h-4 w-56" />
    <Skeleton className="h-3 w-40" />
    <Skeleton className="h-3 w-48" />
  </>
)
