// The runs of the background jobs (docs/design/screens.md §4, Feed).
import { ArrowUpIcon, CaretRightIcon } from "@phosphor-icons/react"
import { PlaceIcon } from "#/components/shell/place-icon"
import { Link } from "@tanstack/react-router"
import { useEffect, useSyncExternalStore } from "react"
import { EmptyScreen } from "#/components/shell/screen"
import { Badge } from "#/components/ui/badge"
import { Button } from "#/components/ui/button"
import { Card, CardContent, CardHeader } from "#/components/ui/card"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item"
import { NativeSelect, NativeSelectOption } from "#/components/ui/native-select"
import {
  SegmentedControl,
  SegmentedControlItem,
} from "#/components/ui/segmented-control"
import { LoadingStatus, Skeleton } from "#/components/ui/skeleton"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import type { JobRun } from "../../contract"
import { OFFLINE_WHY } from "../devices/passkeys-flow"
import { DidNotLoad } from "../did-not-load"
import { focusField } from "../form"
import {
  idOf,
  type JobsPage,
  type JobsState,
  listPage,
  MORE,
  type Only,
  RUNS_TITLE,
  TRY_AGAIN,
} from "./jobs-page"
import { Offline, RunActions, RunLine, Said, StatusIcon } from "./run-parts"
import { byDay, clock, nextUp, none } from "./words"

type Props = { page: JobsPage; state: JobsState }

export default function RunList({ page = listPage }: { page?: JobsPage }) {
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  const { focus, failed, runs, offline, unseen } = state
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  return (
    <>
      <LoadingStatus>{runs || failed ? "" : "Loading jobs"}</LoadingStatus>
      <Said said={state.said} />
      {offline ? <Offline what={runs ? "runs" : null} state={state} /> : null}
      {isEmpty(state) ? (
        <NothingYet state={state} />
      ) : (
        <Chips {...{ page, state }} />
      )}
      {unseen > 0 ? (
        <Button
          type="button"
          className="fixed bottom-(--toast-bottom) left-1/2 z-20 -translate-x-1/2 shadow-lg"
          onClick={page.showNew}
        >
          <ArrowUpIcon aria-hidden="true" />
          {unseen} new {unseen === 1 ? "run" : "runs"} · Show
        </Button>
      ) : null}
      {isEmpty(state) ? null : <Runs {...{ page, state }} />}
    </>
  )
}

const isFiltered = ({ only, jobId }: JobsState) =>
  only !== "all" || jobId !== ""
/** `stale`: these are none under the filter before. */
const isEmpty = (state: JobsState) =>
  state.runs?.length === 0 && !state.stale && !isFiltered(state)

function NothingYet({ state: { overview } }: Pick<Props, "state">) {
  const [next] = nextUp(overview?.jobs ?? [])
  return (
    <EmptyScreen icon={<PlaceIcon of="/more/jobs" />} title="No jobs yet">
      What runs in the background shows up here.
      {next ? ` The first is ${next.title}, about ${clock(next.nextAt)}.` : ""}
    </EmptyScreen>
  )
}

const CHIPS: { only: Only; name: string }[] = [
  { only: "all", name: "All" },
  { only: "needs-you", name: "Failed" },
  { only: "unfinished", name: "Running" },
]

function Chips({ page, state: { only, overview, offline } }: Props) {
  const counts = {
    all: 0,
    "needs-you": overview?.needsYou ?? 0,
    unfinished: overview?.unfinished ?? 0,
  }
  return (
    <fieldset
      disabled={offline}
      aria-describedby={offline ? OFFLINE_WHY : undefined}
    >
      <legend className="sr-only">Show</legend>
      <SegmentedControl>
        {CHIPS.map((chip) => {
          const count = counts[chip.only]
          return (
            <SegmentedControlItem
              key={chip.only}
              name="runs-shown"
              value={chip.only}
              checked={only === chip.only}
              aria-label={count > 0 ? `${chip.name}, ${count}` : undefined}
              onChange={page.on.chip}
            >
              {chip.name}
              {count > 0 ? (
                <span
                  className={cn(
                    "ml-1.5 tabular-nums",
                    // Solid under it: red is too weak on the bare wallpaper.
                    chip.only === "needs-you" &&
                      only !== chip.only &&
                      "rounded-full bg-glass-solid px-2 py-0.5 text-destructive"
                  )}
                >
                  {count}
                </span>
              ) : null}
            </SegmentedControlItem>
          )
        })}
      </SegmentedControl>
    </fieldset>
  )
}

function Runs({ page, state }: Props) {
  const { runs, overview, at, failed, stale, jobId, offline } = state
  const [next] = nextUp(overview?.jobs ?? [])
  return (
    <section aria-labelledby={RUNS_TITLE} aria-busy={stale}>
      <Card className="wrap-anywhere">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-32">
            <h2
              id={RUNS_TITLE}
              tabIndex={-1}
              className="text-heading outline-none"
            >
              Runs
            </h2>
            {next ? (
              <p className="text-meta text-muted-foreground">
                Next: {next.title}, about {clock(next.nextAt)}
              </p>
            ) : null}
          </div>
          <NativeSelect
            className="max-w-full"
            aria-label="Job"
            value={jobId}
            disabled={offline || !overview}
            aria-describedby={offline ? OFFLINE_WHY : undefined}
            onChange={page.on.job}
          >
            <NativeSelectOption value="">All jobs</NativeSelectOption>
            {overview?.jobs.map((job) => (
              <NativeSelectOption key={job.jobId} value={job.jobId}>
                {job.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </CardHeader>
        {failed ? (
          <CardContent className="flex flex-col items-start gap-4">
            <DidNotLoad what="Jobs" id={TRY_AGAIN} onAgain={page.on.tryAgain} />
          </CardContent>
        ) : null}
        {!runs && !failed ? <Loading /> : null}
        {runs?.length ? (
          <div className={cn("flex flex-col gap-4", stale && "opacity-60")}>
            {byDay(runs, at).map(({ day, runs: ofDay }) => (
              <section key={day} aria-label={day}>
                <h3 className="px-(--card-spacing) pb-2 text-meta text-muted-foreground">
                  {day}
                </h3>
                <ul className="list-[''] divide-y border-y">
                  {ofDay.map((run) => (
                    <li key={run.runId}>
                      <Run {...{ run, page, state }} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : null}
        {runs?.length === 0 ? (
          <CardContent className="flex flex-col items-start gap-4">
            <PlaceIcon
              of="/more/jobs"
              aria-hidden="true"
              className="size-8 text-brand"
            />
            <p>{none(state)}</p>
            <Button
              type="button"
              variant="secondary"
              disabled={offline}
              focusableWhenDisabled
              onClick={page.on.clearFilter}
            >
              Clear filter
            </Button>
          </CardContent>
        ) : null}
        <Older {...{ page, state }} />
      </Card>
    </section>
  )
}

/** Older ones, and why they didn't come. */
function Older({
  page,
  state: { runs, nextCursor, busy, offline, stale, said },
}: Props) {
  const problem = said?.problem?.runId === null ? said.text : null
  if (!runs || (!nextCursor && !problem)) return null
  return (
    <CardContent className="flex flex-col gap-3">
      {problem ? <p>{problem}</p> : null}
      {nextCursor ? (
        <Button
          id={MORE}
          type="button"
          variant="secondary"
          disabled={offline || stale || busy !== null}
          focusableWhenDisabled
          onClick={page.on.showMore}
        >
          {busy === MORE ? <Spinner aria-label="Loading older runs" /> : null}
          Show older runs
        </Button>
      ) : null}
    </CardContent>
  )
}

function Run({ run, page, state }: Props & { run: JobRun }) {
  const { runId, title, createdAt, isDismissed } = run
  return (
    <>
      <Item
        className="flex-nowrap rounded-none focus-visible:-outline-offset-4 focus-visible:ring-inset"
        render={
          <Link
            id={idOf.row(runId)}
            to="/more/jobs/$runId"
            params={{ runId }}
          />
        }
      >
        <ItemMedia variant="icon">
          <StatusIcon run={run} />
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="line-clamp-none flex-wrap wrap-anywhere">
            {title}
            {isDismissed ? (
              <Badge variant="secondary" className="ml-2">
                Dismissed
              </Badge>
            ) : null}
          </ItemTitle>
          <ItemDescription className="line-clamp-3 tabular-nums">
            <RunLine run={run} at={state.at} />
          </ItemDescription>
        </ItemContent>
        <time
          dateTime={createdAt.toISOString()}
          className="self-start pt-0.5 text-meta text-muted-foreground tabular-nums"
        >
          {clock(createdAt)}
        </time>
        <CaretRightIcon
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground"
        />
      </Item>
      <RunActions {...{ run, page, state }} className="pr-4 pb-4 pl-13" />
    </>
  )
}

const Loading = () => (
  <CardContent className="flex flex-col gap-5">
    {["w-40", "w-32", "w-44"].map((width) => (
      <div key={width} className="flex items-center gap-3">
        <Skeleton className="size-6" />
        <div className="flex flex-col gap-2">
          <Skeleton className={cn("h-4", width)} />
          <Skeleton className="h-3 w-52" />
        </div>
      </div>
    ))}
  </CardContent>
)
