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
  const router = useRouter()
  // What failed, as it was then: both move on while the card still shows.
  const [{ href, pathname }] = useState(router.state.location)
  const match = useMatch({ strict: false })
  const [{ routeId, status }] = useState(match)
  const [id, setId] = useState<string>()
  const [where] = useState({ route: pathname, routeId })
  useEffect(() => reportScreen(error, where, setId), [error, where])

  const page = MORE_PAGES.find(({ to }) => to === pathname)
  const place = page ?? [...TABS, MORE].find(({ to }) => to === pathname)
  const card = (
    <EmptyScreen
      alert
      icon={<WarningCircleIcon />}
      title={`${place?.name ?? "This page"} didn\u2019t load`}
      action={<Retry href={href} inPlace={status === "error"} />}
      // Its room is kept, so nothing moves under your thumb when it comes.
      note={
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
      }
    >
      Something went wrong while opening it. Try again in a moment.
    </EmptyScreen>
  )
  if (page) return <PageScreen name={page.name}>{card}</PageScreen>
  if (place === MORE)
    return (
      <PageScreen name={MORE.name} up={TABS[0]}>
        {card}
      </PageScreen>
    )
  return (
    <TabScreen name={place?.name ?? "Something went wrong"}>{card}</TabScreen>
  )
}

/** Retry: what a tap does is in retry.ts. */
function Retry({ href, inPlace }: { href: string; inPlace: boolean }) {
  const router = useRouter()
  // Asked of the router: it draws a new card when it starts, and another
  // when that fails too, so nothing kept in here would last.
  const busy = useRouterState({
    select: (state) => state.isLoading && state.location.href === href,
  })
  return (
    <a
      href={href}
      data-retry
      ref={busy ? keepFocus : undefined}
      onClick={retry({ router, busy, inPlace })}
      aria-disabled={busy || undefined}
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
