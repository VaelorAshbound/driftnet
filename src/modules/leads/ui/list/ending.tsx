import { useEffect, useRef } from "react"
import { Button } from "#/components/ui/button"
import { Spinner } from "#/components/ui/spinner"
import { END, type LeadsPage, type LeadsState, MORE } from "./leads-page"

/** Asks for the next page as soon as this is near. */
export function whenNear(end: Element, showMore: () => unknown) {
  const near = new IntersectionObserver(
    (seen) => {
      // Several, when it was busy: the last one is how it is now.
      if (seen.at(-1)?.isIntersecting) void showMore()
    },
    { rootMargin: "300px" }
  )
  near.observe(end)
  return () => near.disconnect()
}

/** The end of the list, or the next page as it comes near. */
export function Ending({
  page,
  state,
  count,
}: {
  page: LeadsPage
  state: LeadsState
  count: number
}) {
  const { more, nextCursor, stale, offline } = state
  const end = useRef<HTMLDivElement>(null)
  const isWanted = nextCursor !== null && more === "idle" && !stale && !offline
  useEffect(() => {
    if (end.current && isWanted) return whenNear(end.current, page.showMore)
    // The cursor: a page can come so fast that the end was never away, and
    // then nothing would say that it is near.
  }, [page, isWanted, nextCursor])
  return (
    <div
      ref={end}
      id={END}
      tabIndex={-1}
      className="flex min-h-14 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t p-1.5 text-center text-meta text-muted-foreground outline-none"
    >
      <End page={page} state={state} count={count} />
    </div>
  )
}

function End({
  page,
  state,
  count,
}: {
  page: LeadsPage
  state: LeadsState
  count: number
}) {
  const { more, nextCursor, hasRest, offline, words, sourceId } = state
  if (hasRest) return "There are more. Type more of the name."
  // How many a search or a source has, nothing says (screens.md, gap 2).
  if (!nextCursor)
    return words || sourceId ? "That’s all" : `That’s all ${count}`
  if (offline) return "Older ones need a connection."
  if (more === "failed")
    return (
      <>
        <span role="alert">Older ones didn’t load.</span>
        <Button
          id={MORE}
          type="button"
          variant="ghost"
          size="sm"
          onClick={page.on.showMore}
        >
          Try again
        </Button>
      </>
    )
  return (
    <>
      <Spinner aria-hidden="true" /> Getting more
    </>
  )
}
