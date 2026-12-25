import { ArrowClockwiseIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { Badge } from "#/components/ui/badge"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import { PlaceIcon } from "./place-icon"
import { COMING, coming, MORE_PAGES, TABS } from "./places"
import { pressRefresh } from "./refresh"
import { toTop } from "./to-top"

/** One row, a link or not: the icon, and its name from 1280px. */
const row = "flex items-center gap-3 rounded-full px-3 max-xl:justify-center"
const icon = "size-6 shrink-0"
/** A row you can press. */
const control = cn(
  row,
  focusRing,
  "relative not-focus-visible:outline-none hover:bg-secondary",
  "[&>svg]:transition-[scale] [&>svg]:duration-(--duration-fast) [&>svg]:ease-out motion-safe:active:[&>svg]:scale-97"
)

/**
 * The menu of the Columns layout (docs/design/screens.md §1): from 1024px it
 * stands left of the screen instead of the tab bar. Below 1280px it shows
 * icons that keep their names for a screen reader. Solid, not glass: that
 * keeps the glass budget for the content.
 */
export function Menu() {
  return (
    <nav
      aria-label="Main"
      data-slot="menu"
      className={cn(
        "glass bg-sidebar backdrop-filter-none",
        "fixed top-[calc(--spacing(4)+env(safe-area-inset-top))] bottom-[calc(--spacing(4)+env(safe-area-inset-bottom))] left-(--menu-x) z-10 hidden w-(--menu-width) flex-col rounded-xl p-2 select-none lg:flex xl:p-3",
        // It scrolls by itself only in a window too short for all its rows:
        // axe can't judge text inside a scroll box. The rows take 45rem with
        // the margins, the phone's safe areas up to 4rem more.
        "scroll-py-2 [@media(max-height:49rem)]:overflow-y-auto"
      )}
    >
      <ul className="grid gap-0.5">
        {TABS.map((place) => (
          <li key={place.to}>
            <Row {...place} className="min-h-12" />
          </li>
        ))}
      </ul>
      <h2
        id="menu-more"
        className="mx-3 mt-5 mb-1.5 text-meta text-muted-foreground max-xl:sr-only"
      >
        More
      </h2>
      <ul
        aria-labelledby="menu-more"
        className="grid gap-0.5 max-xl:mt-3 max-xl:border-t max-xl:pt-3"
      >
        {MORE_PAGES.map((place) => (
          <li key={place.to}>
            <Row {...place} className="min-h-11" />
          </li>
        ))}
        {COMING.map(({ name }) => (
          <li key={name} className="text-muted-foreground max-xl:hidden">
            <div {...coming(name)} className={cn(row, "min-h-11")}>
              <PlaceIcon of={name} aria-hidden="true" className={icon} />
              <span className="min-w-0 flex-1">{name}</span>
              <Badge variant="outline">Coming</Badge>
            </div>
          </li>
        ))}
      </ul>
      {/* Not a place, so not in the lists, but at the menu's end. */}
      <button
        type="button"
        data-slot="menu-refresh"
        onClick={pressRefresh}
        className={cn(control, "mt-auto min-h-11 shrink-0 text-left")}
      >
        <ArrowClockwiseIcon aria-hidden="true" className={icon} />
        <span className="min-w-0 flex-1 max-xl:sr-only">Refresh</span>
      </button>
    </nav>
  )
}

type Place = (typeof TABS)[number] | (typeof MORE_PAGES)[number]

function Row({ to, name, className }: Place & { className: string }) {
  return (
    <Link
      to={to}
      // With a query (a push notification's link) it's still here.
      activeOptions={{ exact: true, includeSearch: false }}
      onClick={toTop}
      className={cn(
        control,
        "aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-body-strong [&[aria-current=page]>svg]:text-sidebar-accent-foreground",
        "contrast-more:aria-[current=page]:bg-foreground contrast-more:aria-[current=page]:text-sidebar contrast-more:[&[aria-current=page]>svg]:text-sidebar",
        // The browser draws a plate in the page's colour behind text here,
        // which would hide the chosen row's name: not for that one.
        "forced-colors:[&[aria-current=page]>span]:forced-color-adjust-none",
        "forced-colors:aria-[current=page]:bg-[SelectedItem] forced-colors:aria-[current=page]:text-[SelectedItemText] forced-colors:[&[aria-current=page]>svg]:text-[SelectedItemText]",
        className
      )}
    >
      {({ isActive }) => (
        <>
          <PlaceIcon
            of={to}
            aria-hidden="true"
            weight={isActive ? "fill" : "regular"}
            className={icon}
          />
          <span className="min-w-0 flex-1 max-xl:sr-only">{name}</span>
        </>
      )}
    </Link>
  )
}
