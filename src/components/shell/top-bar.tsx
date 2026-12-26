import type { ReactNode } from "react"
import { ArrowLeftIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import { followScroll } from "./follow-scroll"
import { goBack } from "./go-back"
import { type JOBS, MORE, type SETTINGS, type TABS } from "./places"

/** 16px in from the sides, clear of the phone's safe areas; from 1024px the
 *  column itself is clear of them. For a screen and its top row alike. */
export const sides =
  "pr-[calc(--spacing(4)+env(safe-area-inset-right))] pl-[calc(--spacing(4)+env(safe-area-inset-left))] lg:px-0"

/** A 48px round control in the top row (tokens.md, Space and size). */
export const round = cn(
  focusRing,
  "grid size-12 shrink-0 place-items-center rounded-full [&>svg]:size-6",
  "transition-[scale] duration-(--duration-fast) ease-out motion-safe:active:scale-94"
)

/**
 * The row above a screen, inside its `<main>` and so in line with the
 * column at every width. It leaves and comes back with the scroll
 * (follow-scroll.ts): the outer box is the track the row travels in, never
 * longer than the page, and only the controls in it take a tap.
 */
export function TopRow({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      ref={followScroll}
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 z-10 max-h-full",
        className
      )}
    >
      <header
        data-slot="top-row"
        className={cn(
          sides,
          "sticky top-0 flex items-start gap-2 pt-(--top-row) pb-2 *:pointer-events-auto"
        )}
      >
        {children}
      </header>
    </div>
  )
}

/** The page one level up: where the arrow goes, and what it's called. */
export type Up =
  | typeof MORE
  | (typeof TABS)[number]
  | typeof JOBS
  | typeof SETTINGS

/**
 * The bar of More and the pages under it (docs/design/screens.md §1):
 * "← Jobs", one glass capsule with the way back and the page's name, which
 * takes focus when the page opens (focus.ts). A name too long for one line
 * takes two: both fit in the 48px. With large text on a narrow screen it
 * grows. `action` stands beside it, at the right end.
 */
export function TopBar({
  name,
  up,
  action,
}: {
  name: string
  up: Up
  action?: ReactNode
}) {
  return (
    <TopRow>
      <div className="glass flex min-h-12 max-w-full items-center rounded-3xl pr-5">
        <Link
          to={up.to}
          onClick={goBack}
          aria-label={`Back to ${up.name}`}
          className={cn(
            round,
            "focus-visible:-outline-offset-2 focus-visible:ring-inset"
          )}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Link>
        <h1
          id="screen-name"
          data-screen-name
          tabIndex={-1}
          className="text-heading wrap-anywhere"
        >
          {name}
        </h1>
      </div>
      {action}
    </TopRow>
  )
}

/** Today's way to More on a phone; from 1024px the menu lists its pages. */
export function MoreButton() {
  return (
    <TopRow className="lg:hidden">
      <Link
        to={MORE.to}
        aria-label={MORE.name}
        className={cn("glass ml-auto", round)}
      >
        <MORE.Icon aria-hidden="true" />
      </Link>
    </TopRow>
  )
}
