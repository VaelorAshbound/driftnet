import { Link } from "@tanstack/react-router"
import {
  ChatCircleIcon,
  CrosshairIcon,
  HandshakeIcon,
  HouseIcon,
  PaperPlaneTiltIcon,
} from "@phosphor-icons/react"

/** The five tabs, in order (docs/design/screens.md §1). */
export const TABS = [
  { to: "/", name: "Today", Icon: HouseIcon },
  { to: "/leads", name: "Leads", Icon: CrosshairIcon },
  { to: "/approve", name: "Approve", Icon: PaperPlaneTiltIcon },
  { to: "/inbox", name: "Inbox", Icon: ChatCircleIcon },
  { to: "/deals", name: "Deals", Icon: HandshakeIcon },
] as const

export function TabBar() {
  return (
    <nav aria-label="Main">
      {TABS.map(({ to, name, Icon }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: true }}
          className="inline-grid size-12 place-items-center"
        >
          <Icon aria-hidden="true" />
          <span className="sr-only">{name}</span>
        </Link>
      ))}
    </nav>
  )
}
