import { Link } from "@tanstack/react-router"
import {
  ChatCircleIcon,
  CrosshairIcon,
  HandshakeIcon,
  HouseIcon,
  PaperPlaneTiltIcon,
} from "@phosphor-icons/react"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import { toTop } from "./to-top"

/** The five tabs, in order (docs/design/screens.md §1). */
export const TABS = [
  { to: "/", name: "Today", Icon: HouseIcon },
  { to: "/leads", name: "Leads", Icon: CrosshairIcon },
  { to: "/approve", name: "Approve", Icon: PaperPlaneTiltIcon },
  { to: "/inbox", name: "Inbox", Icon: ChatCircleIcon },
  { to: "/deals", name: "Deals", Icon: HandshakeIcon },
] as const

/** A tab's place in the bar: 58 x 52 (tokens.md, Space and size), or as wide
 *  as five can be on this screen (--tab, below). */
const place = "grid h-13 w-(--tab) place-items-center rounded-full"

/** The floating tab bar: glass, with the lens on the tab you're at. */
export function TabBar() {
  return (
    <nav
      aria-label="Main"
      data-slot="tab-bar"
      className={cn(
        "glass group/tabs fixed right-[env(safe-area-inset-right)] bottom-(--tab-bar) left-[env(safe-area-inset-left)] z-10 mx-auto w-fit rounded-full p-1 select-none",
        // Large text or zoom: narrower tabs, not tabs off the screen, which
        // nobody could scroll to. The 16px: the rim, and as much outside it.
        "[--tab:min(--spacing(14.5),calc((100vw-env(safe-area-inset-left)-env(safe-area-inset-right)-(--spacing(4)))/5))]"
      )}
    >
      <ul className="flex">
        {TABS.map(({ to, name, Icon }) => (
          <li key={to}>
            <Link
              to={to}
              // With a query (a push notification's link) it's still here.
              activeOptions={{ exact: true, includeSearch: false }}
              onClick={toTop}
              className={cn(
                place,
                focusRing,
                "relative text-foreground not-focus-visible:outline-none hover:bg-secondary",
                "[&>svg]:transition-[scale] [&>svg]:duration-(--duration-fast) [&>svg]:ease-out motion-safe:active:[&>svg]:scale-97",
                // Over the lens on the tab beside it, so the outline is
                // whole; the lens stays over the icon of its own tab.
                "focus-visible:not-aria-[current=page]:z-1"
              )}
            >
              <Icon aria-hidden="true" className="size-6.5" />
              <span className="sr-only">{name}</span>
            </Link>
          </li>
        ))}
      </ul>
      <TabLens />
    </nav>
  )
}

/**
 * The lit tile on the tab you're at. The tile and the five filled icons are
 * one layer over the bar, cut to that tab: moving the cut moves both, so an
 * icon changes exactly at the tile's edge. Its place is read from
 * aria-current, so what is seen and what is announced can't differ; a page
 * that is no tab has none.
 */
function TabLens() {
  return (
    <div
      aria-hidden="true"
      data-slot="tab-lens"
      className={cn(
        "pointer-events-none absolute inset-0 hidden bg-accent p-1 text-brand shadow-(--lens-sheen) group-has-[[aria-current=page]]/tabs:flex",
        "[--at:0] group-has-[li:nth-child(2)>[aria-current=page]]/tabs:[--at:1] group-has-[li:nth-child(3)>[aria-current=page]]/tabs:[--at:2] group-has-[li:nth-child(4)>[aria-current=page]]/tabs:[--at:3] group-has-[li:nth-child(5)>[aria-current=page]]/tabs:[--at:4]",
        "[clip-path:inset(--spacing(1)_calc(--spacing(1)+(4-var(--at))*var(--tab))_--spacing(1)_calc(--spacing(1)+var(--at)*var(--tab))_round_--spacing(6.5))]",
        "transition-[clip-path] duration-(--duration-move) ease-(--ease-drawer) motion-reduce:transition-none",
        "contrast-more:bg-foreground contrast-more:text-glass-solid contrast-more:shadow-none",
        "forced-colors:bg-[SelectedItem] forced-colors:text-[SelectedItemText]"
      )}
    >
      {TABS.map(({ to, Icon }) => (
        <span key={to} className={place}>
          <Icon weight="fill" className="size-6.5" />
        </span>
      ))}
    </div>
  )
}
