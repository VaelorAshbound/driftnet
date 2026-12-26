// The Leads tab (docs/design/screens.md §5, List): what stands where. What it
// does: leads-page.ts.
import { ArrowUpIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { ScriptOnce, useRouter, useSearch } from "@tanstack/react-router"
import {
  type ReactNode,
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
import { earlyTapsScript, stopKeepingTaps, tapAgain } from "#/lib/early-taps"
import { cn } from "#/lib/utils"
import { focusField, OFFLINE, OFFLINE_WHY } from "#/modules/foundation/client"
import type { FirstLeads, LeadRow } from "../../contract"
import type { AddLead } from "../add/add-lead"
import { AddButton, AddSheet } from "../add/add-sheet"
import { theSheet } from "../add/the-sheet"
import { Actions, RowNote } from "./actions"
import { followAddress, openBeside, toLead } from "./address"
import { LEAVES_MS } from "./decide"
import { Ending } from "./ending"
import { Keys } from "./keys-card"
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
import { ofLead, pointed, titleOf } from "./places"
import { Narrowed, Nothing } from "./nothing"
import { startOf } from "./state"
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
  const isIfLost = focus?.isIfLost || focus?.field === TRY_AGAIN
  if (isIfLost && has && has !== body) return
  if (focus?.field !== LIST) return focusField(focus, page)
  page.getElementById(LIST)?.focus({ preventScroll: true })
}

/** With the page, or after it (ADR 0017). Neither: the list asks. */
export type Brought = {
  ready?: FirstLeads
  later?: Promise<FirstLeads | undefined>
}

export default function LeadList({
  page = theLeads,
  sheet = theSheet,
  brought: { ready, later } = {},
}: {
  page?: LeadsPage
  sheet?: AddLead
  brought?: Brought
}) {
  const first = ready ?? (later && use(later))
  // On the server the page's store is everybody's: they never go into it.
  const [begun] = useState(() => (first ? startOf(first) : page.state()))
  const asked = useAsked()
  const { view, sourceId } = asked
  const isBeside = use(BesideContext)
  const router = useRouter()
  // Before anything is drawn: what it had for another address isn't shown.
  useLayoutEffect(() => {
    if (first) page.begin(first)
    if (isBeside) return openBeside(page)
    return followAddress(page, router, { view, sourceId })
  }, [page, router, isBeside, view, sourceId, first])
  const now = useSyncExternalStore(page.subscribe, page.state, () => begun)
  useEffect(() => page.watch(window), [page])
  useEffect(() => sheet.opensWith(toLead(router)), [sheet, router])
  // After it: from here on the buttons do what they say.
  useLayoutEffect(() => stopKeepingTaps(window), [])
  useEffect(
    () => (isBeside ? undefined : tapAgain(window, LEAVES_MS + 50)),
    [isBeside]
  )
  const { focus } = now
  useEffect(() => moveFocus(focus, document), [focus])
  const isAsked = now.view === asked.view && now.sourceId === asked.sourceId
  // Until the page has heard of a new address, it shows none of the old rows.
  const state = isAsked ? now : { ...now, ...asked, rows: null, failed: null }

  return (
    <>
      <ScriptOnce>{earlyTapsScript}</ScriptOnce>
      <Says state={state} />
      {isEmpty(state) ? (
        <NoLeads sheet={sheet} offline={state.offline} />
      ) : (
        <SomeLeads page={page} sheet={sheet} state={state} />
      )}
      {/* The same one with and without leads: the first is added in it. */}
      {isBeside ? null : <AddSheet sheet={sheet} />}
    </>
  )
}

function NoLeads({ sheet, offline }: { sheet: AddLead; offline: boolean }) {
  return (
    <EmptyScreen
      icon={<PlaceIcon of="/leads" />}
      title="No leads yet"
      action={<AddButton sheet={sheet} offline={offline} />}
      note={
        offline ? (
          <p id={OFFLINE_WHY} className="text-meta text-muted-foreground">
            {OFFLINE}
          </p>
        ) : null
      }
    >
      Businesses the engine finds land here with their audit and score, after
      its first search.
    </EmptyScreen>
  )
}

function SomeLeads({
  page,
  sheet,
  state,
}: {
  page: LeadsPage
  sheet: AddLead
  state: LeadsState
}) {
  return (
    <>
      {state.failed && !state.overview ? null : (
        <>
          <TopRow page={page} state={state} sheet={sheet} />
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
          <Card
            className="gap-0 py-0"
            onFocus={ofLead(setPeeked)}
            onPointerOver={pointed(setPeeked)}
          >
            <Narrowed page={page} state={state} />
            {state.offline ? (
              <p
                id={OFFLINE_WHY}
                className="border-b px-4 py-3 text-meta text-muted-foreground"
              >
                {OFFLINE}
              </p>
            ) : null}
            {shown.length === 0 && !state.nextCursor ? (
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
                    <Folds key={lead.leadId} state={state} leadId={lead.leadId}>
                      <Row
                        lead={lead}
                        at={state.at}
                        words={state.words}
                        note={<RowNote page={page} state={state} lead={lead} />}
                      >
                        <Actions page={page} state={state} lead={lead} />
                      </Row>
                    </Folds>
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
      {rows ? (
        <aside
          aria-label="Beside the list"
          className="absolute top-(--screen-top) bottom-(--screen-bottom) left-full ml-(--gutter) hidden w-(--side-width) lg:block"
        >
          <div className="sticky top-(--screen-top) flex flex-col gap-3">
            {peek ? <Peek lead={peek} at={state.at} /> : null}
            <Keys page={page} peeked={peek?.leadId} />
          </div>
        </aside>
      ) : null}
    </>
  )
}

/** Folds away while the ones below close up; under reduced motion it only
 *  fades. One that comes back fades in. */
function Folds({
  state: { leaving, back },
  leadId,
  children,
}: {
  state: LeadsState
  leadId: string
  children: ReactNode
}) {
  const isLeaving = leaving?.leadId === leadId
  return (
    <li
      id={rowOf(leadId)}
      tabIndex={-1}
      aria-labelledby={titleOf(leadId)}
      data-leaving={isLeaving ? "" : undefined}
      className={cn(
        "grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out",
        "outline-none focus-visible:rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
        "data-leaving:pointer-events-none data-leaving:opacity-0 motion-safe:data-leaving:grid-rows-[0fr]",
        back === leadId && "starting:opacity-0",
        isLeaving && leaving.to === "saved" && "bg-brand/16"
      )}
    >
      <div className={cn("min-h-0 min-w-0", isLeaving && "overflow-hidden")}>
        {children}
      </div>
    </li>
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
