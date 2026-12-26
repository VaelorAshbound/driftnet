// The Leads tab (docs/design/screens.md §5, List): what stands where. What it
// does: leads-page.ts.
import { ArrowUpIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { useRouter, useSearch } from "@tanstack/react-router"
import {
  use,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react"
import { PlaceIcon } from "#/components/shell/place-icon"
import { BesideContext, EmptyScreen } from "#/components/shell/screen"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { LoadingStatus } from "#/components/ui/skeleton"
import { cn } from "#/lib/utils"
import { focusField } from "#/modules/foundation/client"
import type { LeadRow } from "../../contract"
import { followAddress, openBeside } from "./address"
import { Ending } from "./ending"
import { Marks, Row, seenAt, Site } from "./lead-row"
import {
  type Asked,
  LIST,
  rowOf,
  type LeadsPage,
  type LeadsState,
  theLeads,
  TRY_AGAIN,
} from "./leads-page"
import { Narrowed, Nothing } from "./nothing"
import { TopRow, Views } from "./top-row"
import { nameOf, sourceIn, viewIn } from "./words"
import { WaitingList } from "./waiting-list"

/** What the address asks for. That of a tab beside this one is another's. */
function useAsked(): Pick<Asked, "view" | "sourceId"> {
  const isBeside = use(BesideContext)
  const { view, source } = useSearch({ strict: false })
  return {
    view: (!isBeside && viewIn(view)) || "new",
    sourceId: (!isBeside && sourceIn(source)) || "",
  }
}

/** The list is longer than the screen: focus alone would scroll to its top.
 *  And a load may fail long after: who went on meanwhile, to type, keeps it. */
export function moveFocus(
  focus: LeadsState["focus"],
  page: Pick<Document, "getElementById" | "activeElement" | "body">
) {
  const { activeElement: has, body } = page
  if (focus?.field === TRY_AGAIN && has && has !== body) return
  if (focus?.field !== LIST) return focusField(focus, page)
  page.getElementById(LIST)?.focus({ preventScroll: true })
}

export default function LeadList({ page = theLeads }: { page?: LeadsPage }) {
  const asked = useAsked()
  const { view, sourceId } = asked
  const isBeside = use(BesideContext)
  const router = useRouter()
  // Before anything is drawn: what it had for another address isn't shown.
  useLayoutEffect(() => {
    if (isBeside) return openBeside(page)
    return followAddress(page, router, { view, sourceId })
  }, [page, router, isBeside, view, sourceId])
  const now = useSyncExternalStore(page.subscribe, page.state, page.state)
  useEffect(() => page.watch(window), [page])
  const { focus } = now
  useEffect(() => moveFocus(focus, document), [focus])
  const isAsked = now.view === asked.view && now.sourceId === asked.sourceId
  // Until the page has heard of a new address, it shows none of the old rows.
  const state = isAsked ? now : { ...now, ...asked, rows: null, failed: null }

  if (isEmpty(state))
    return (
      <>
        <Says state={state} />
        <EmptyScreen icon={<PlaceIcon of="/leads" />} title="No leads yet">
          Businesses the engine finds land here with their audit and score,
          after its first search.
        </EmptyScreen>
      </>
    )
  return (
    <>
      <Says state={state} />
      {state.failed && !state.overview ? null : (
        <>
          <TopRow page={page} state={state} />
          <Views page={page} state={state} />
        </>
      )}
      <NewOnes page={page} state={state} />
      {state.failed ? (
        <DidNotLoad page={page} state={state} />
      ) : (
        <Leads page={page} state={state} rows={state.rows} />
      )}
    </>
  )
}

/** Nothing at all, not only nothing here. */
const isEmpty = ({ rows, overview, words, typed, sourceId }: LeadsState) =>
  rows?.length === 0 &&
  !words &&
  !typed &&
  !sourceId &&
  overview !== null &&
  Object.values(overview.counts).every((count) => count === 0)

/** How many wait on top. */
const newOnes = ({ held, unseen }: LeadsState) => {
  if (held) return `${held.rows.length}+ new`
  return unseen ? `${unseen} new` : ""
}

/** For who doesn't see the list change. */
function Says({ state }: { state: LeadsState }) {
  const { rows, words, stale, failed } = state
  if (!rows)
    return <LoadingStatus>{failed ? "" : "Loading leads"}</LoadingStatus>
  const count = words && !stale ? found(state, rows) : ""
  return <LoadingStatus>{newOnes(state) || count}</LoadingStatus>
}

function found({ nextCursor, hasRest }: LeadsState, { length }: LeadRow[]) {
  if (length === 0) return "Nothing found"
  const more = nextCursor || hasRest ? " or more" : ""
  return `${length}${more} found`
}

/** Its section is there before the leads are: the focus can wait in it. */
function Leads({
  page,
  state,
  rows,
}: {
  page: LeadsPage
  state: LeadsState
  rows: LeadRow[] | null
}) {
  const [peeked, setPeeked] = useState<string>()
  const shown = rows?.slice(state.unseen) ?? []
  const peek = shown.find(({ leadId }) => leadId === peeked) ?? shown[0]
  return (
    <>
      <section
        id={LIST}
        tabIndex={-1}
        aria-label={state.isEverywhere ? "Every view" : nameOf(state.view)}
        aria-busy={state.stale || !rows}
        className="rounded-xl outline-none"
      >
        {rows ? (
          <Card className="gap-0 py-0">
            <Narrowed page={page} state={state} />
            {shown.length === 0 ? (
              <Nothing page={page} state={state} />
            ) : (
              <>
                <ul
                  className={cn(
                    "list-[''] divide-y transition-opacity duration-(--duration-fast)",
                    state.stale && "opacity-60"
                  )}
                >
                  {shown.map((lead) => (
                    <li
                      key={lead.leadId}
                      id={rowOf(lead.leadId)}
                      tabIndex={-1}
                      className="outline-none"
                    >
                      <Row
                        lead={lead}
                        at={state.at}
                        words={state.words}
                        onPeek={setPeeked}
                      />
                    </li>
                  ))}
                </ul>
                <Ending page={page} state={state} count={shown.length} />
              </>
            )}
          </Card>
        ) : (
          <WaitingList />
        )}
      </section>
      {peek ? (
        <aside
          aria-label="Beside the list"
          className="absolute top-(--screen-top) bottom-(--screen-bottom) left-full ml-(--gutter) hidden w-(--side-width) lg:block"
        >
          <div className="sticky top-(--screen-top)">
            <Peek lead={peek} at={state.at} />
          </div>
        </aside>
      ) : null}
    </>
  )
}

/** All of the lead you point at, on a wide window. */
function Peek({ lead, at }: { lead: LeadRow; at: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3">
        <p className="text-meta text-muted-foreground">{seenAt(lead, at)}</p>
        <h2 className="text-heading wrap-anywhere">{lead.name}</h2>
        <Site lead={lead} />
        <Marks lead={lead} at={at} />
        <p className="wrap-anywhere">
          {lead.newest.line ?? "Nothing written about them yet."}
        </p>
      </CardContent>
    </Card>
  )
}

/** Over the list, never in it: nothing moves under the finger. */
function NewOnes({ page, state }: { page: LeadsPage; state: LeadsState }) {
  const fresh = newOnes(state)
  if (!fresh) return null
  return (
    <Button
      type="button"
      className="fixed top-[calc(var(--screen-top)+--spacing(2))] left-1/2 z-20 -translate-x-1/2 shadow-lg lg:left-[calc(var(--main-x)+18.75rem)]"
      onClick={page.showNew}
    >
      <ArrowUpIcon aria-hidden="true" />
      {fresh} · Show
    </Button>
  )
}

function DidNotLoad({
  page,
  state: { failed, offline },
}: {
  page: LeadsPage
  state: LeadsState
}) {
  return (
    <EmptyScreen
      alert
      icon={<WarningCircleIcon />}
      title="Leads didn’t load"
      action={
        <Button id={TRY_AGAIN} type="button" onClick={page.on.tryAgain}>
          Try again
        </Button>
      }
      note={
        // Its room is kept, so nothing moves under your thumb when it comes.
        <p className="min-h-[2lh] text-meta text-muted-foreground">
          {failed?.id ? (
            <>
              Request id
              <span className="block wrap-anywhere tabular-nums select-all">
                {failed.id}
              </span>
            </>
          ) : null}
        </p>
      }
    >
      {offline
        ? "They need a connection. They come by themselves when it’s back."
        : "Something went wrong on our side. Your leads are safe."}
    </EmptyScreen>
  )
}
