// A lead's own page (DN-73, docs/design/screens.md §6).
import { UserMinusIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { Link, useRouter } from "@tanstack/react-router"
import {
  type ComponentType,
  lazy,
  Suspense,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react"
import { TABS } from "#/components/shell/places"
import { EmptyScreen, PageScreen } from "#/components/shell/screen"
import { Button, buttonVariants } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { LoadingStatus, Skeleton } from "#/components/ui/skeleton"
import {
  leadPage,
  type LeadPage,
  type LeadPageState,
  NAME,
  TRY_AGAIN,
} from "./lead-page"

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** Whose page a link opens: in the browser only. */
    leadName?: string
  }
}

const [, LEADS] = TABS
/** The list as its tab opens it. */
const NEW = { view: undefined, source: undefined }

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
export const loadProfile = () => import("./profile")
const Profile = lazy(() =>
  loadProfile().then((parts) => ({ default: parts.Profile }))
)
type Leftover = { Leftover: ComponentType<{ page: LeadPage }> }
/** That the lead is gone is said either way. */
export const leftoverFrom = (loading: Promise<Leftover>) =>
  loading.then(
    (parts) => ({ default: parts.Leftover }),
    () => ({ default: () => null })
  )
const Leftover = lazy(() => leftoverFrom(loadProfile()))
/** Loaded when it is asked for: it is most of another page. */
const openSheet = () =>
  void import("../add/the-sheet").then(({ theSheet }) => theSheet.open())

export function LeadScreen({
  leadId,
  page: given,
}: {
  leadId: string
  page?: LeadPage
}) {
  const [page] = useState(() => given ?? leadPage({ leadId }))
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  useEffect(() => page.watch(window), [page])
  // Beside its data, not after it. That it can't be loaded, `lazy` says.
  useEffect(() => void loadProfile().catch(() => {}), [])
  const { lead, isGone, failed, focus } = state
  useEffect(() => moveFocus(focus, document), [focus])
  const isLoading = !lead && !isGone && !failed
  // From the list, it says who it is before the rest is here.
  const known = useNameOfLink()
  const name = lead?.name ?? (isGone ? undefined : known) ?? "Lead"
  return (
    <PageScreen name={name} up={LEADS}>
      <LoadingStatus>{isLoading ? "Loading the lead" : ""}</LoadingStatus>
      {isLoading ? <Loading /> : null}
      {isGone ? (
        <>
          <Gone />
          <Suspense fallback={null}>
            <Leftover page={page} />
          </Suspense>
        </>
      ) : null}
      {failed ? <DidNotLoad page={page} state={state} /> : null}
      {lead ? (
        <Suspense fallback={<Loading />}>
          <Profile lead={lead} asked={leadId} page={page} state={state} />
        </Suspense>
      ) : null}
    </PageScreen>
  )
}

/** After an answer only if its button took the focus with it: by now you may
 *  be somewhere else. */
export function moveFocus(
  focus: LeadPageState["focus"],
  page: Pick<Document, "getElementById" | "activeElement" | "body">
) {
  if (!focus) return
  const { field } = focus
  const { activeElement: has, body } = page
  const isLost =
    !has || has === body || (field === TRY_AGAIN && has.id === NAME)
  if (field !== NAME && !isLost) return
  const isAnswer = field !== NAME && field !== TRY_AGAIN
  page.getElementById(field)?.focus({ preventScroll: isAnswer })
}

const never = () => () => {}
/** Not on the server, nor in the first drawing here: it has no such name. */
function useNameOfLink() {
  const router = useRouter()
  const name = () => router.state.location.state.leadName
  return useSyncExternalStore(never, name, () => undefined)
}

const Loading = () => (
  <Card>
    <CardContent className="flex flex-col gap-3">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-3 w-2/5" />
    </CardContent>
  </Card>
)

const Gone = () => (
  <EmptyScreen
    alert
    icon={<UserMinusIcon />}
    title="This lead is gone"
    action={
      <Link to="/leads" search={NEW} className={buttonVariants()}>
        Back to the leads
      </Link>
    }
    note={
      <Link
        to="/leads"
        search={NEW}
        onClick={openSheet}
        className={buttonVariants({ variant: "ghost" })}
      >
        Add a lead
      </Link>
    }
  >
    It was deleted, or it left by itself because nobody saved it.
  </EmptyScreen>
)

function DidNotLoad({
  page,
  state: { failed, offline },
}: {
  page: LeadPage
  state: LeadPageState
}) {
  return (
    <EmptyScreen
      alert
      icon={<WarningCircleIcon />}
      title="The lead didn’t load"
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
        ? "It needs a connection. It comes by itself when it’s back."
        : "Something went wrong on our side. The lead is safe."}
    </EmptyScreen>
  )
}
