import { useEffect, useState } from "react"
import { ArrowClockwiseIcon, WarningCircleIcon } from "@phosphor-icons/react"
import {
  type ErrorComponentProps,
  useMatch,
  useRouter,
  useRouterState,
} from "@tanstack/react-router"
import { MORE, MORE_PAGES, TABS } from "#/components/shell/places"
import { EmptyScreen, PageScreen, TabScreen } from "#/components/shell/screen"
import { buttonVariants } from "#/components/ui/button"
import { Spinner } from "#/components/ui/spinner"
import { reportScreen } from "./error-reporting"
import { keepFocus, retry } from "./retry"

/**
 * The error card (docs/design/screens.md §1, Error), for every route
 * (src/router.tsx, defaultErrorComponent). It takes the place of the screen
 * that failed, so the frame around it stays; when the frame itself fails, it
 * stands alone. It never shows the error's text, which can hold internals:
 * the report carries it, and the id here finds that report in the log.
 *
 * It replaces the router's built-in page, which styles itself with style=""
 * attributes that the strict CSP blocks (DN-6): classes only, here and in
 * every component (~/Projects/gotchas.md, "React style under a strict CSP").
 */
export function RouteError({ error }: ErrorComponentProps) {
  const { state } = useRouter()
  const { routeId, status } = useMatch({ strict: false })
  // The last match is the screen that failed, or that a failed frame was to
  // show. The router's location may be a step ahead, on the way to another.
  const path = state.matches.at(-1)?.pathname
  const { href, pathname } =
    [state.location, state.resolvedLocation].find(
      (location) => location?.pathname === path
    ) ?? state.location
  // As it was when it failed: all of it moves on while the card still shows.
  const [failed] = useState({
    href,
    route: pathname,
    routeId,
    inPlace: status === "error",
  })
  // Asked of the router: it draws a new card when Retry starts, and another
  // when that fails too, so nothing kept in here would last. A first failure
  // isn't one: the router was at another page until now.
  const busy = useRouterState({
    select: ({ isLoading, location, resolvedLocation }) =>
      isLoading &&
      location.href === failed.href &&
      resolvedLocation?.href === failed.href,
  })
  const [id, setId] = useState<string | null>()
  useEffect(() => reportScreen(error, failed, setId), [error, failed])

  const at = ({ to }: { to: string }) => to === failed.route
  const tab = TABS.find(at)
  const page = [MORE, ...MORE_PAGES].find(at)
  const card = (
    <EmptyScreen
      // Said when it fails, each time, and not again while it tries.
      alert={!busy}
      icon={<WarningCircleIcon />}
      title={`${(tab ?? page)?.name ?? "This page"} didn't load`}
      action={<Retry {...failed} busy={busy} />}
      note={<RequestId id={id} />}
    >
      Something went wrong while opening it. Try again in a moment.
    </EmptyScreen>
  )
  return page ? (
    <PageScreen name={page.name} up={page === MORE ? TABS[0] : MORE}>
      {card}
    </PageScreen>
  ) : (
    <TabScreen name={tab?.name ?? "Something went wrong"}>{card}</TabScreen>
  )
}

/** Its room is kept, so nothing moves under your thumb when it comes. */
function RequestId({ id }: { id: string | null | undefined }) {
  return (
    <p className="min-h-[2lh] text-meta text-muted-foreground">
      {id ? (
        <>
          Request id
          <span className="block wrap-anywhere tabular-nums select-all">
            {id}
          </span>
        </>
      ) : null}
    </p>
  )
}

/** Retry: what a tap does is in retry.ts. */
function Retry({
  href,
  inPlace,
  busy,
}: {
  href: string
  inPlace: boolean
  busy: boolean
}) {
  const router = useRouter()
  return (
    <a
      href={href}
      data-retry
      ref={busy ? keepFocus : undefined}
      onClick={retry({ router, busy, inPlace })}
      className={buttonVariants()}
    >
      {busy ? (
        <Spinner aria-label="Trying again" className="size-5" />
      ) : (
        <ArrowClockwiseIcon aria-hidden="true" data-icon="inline-start" />
      )}
      Retry
    </a>
  )
}
