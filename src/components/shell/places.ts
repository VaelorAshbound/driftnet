import {
  BellIcon,
  ChatCircleIcon,
  CoinsIcon,
  CrosshairIcon,
  DevicesIcon,
  FileTextIcon,
  GearIcon,
  GlobeIcon,
  HandshakeIcon,
  HouseIcon,
  PaperPlaneTiltIcon,
  StackIcon,
} from "@phosphor-icons/react"

// Where you can go (docs/design/screens.md §1), in order: the tab bar and
// the menu both read it, so they can't list different places.

/** The five tabs. */
export const TABS = [
  { to: "/", name: "Today", Icon: HouseIcon },
  { to: "/leads", name: "Leads", Icon: CrosshairIcon },
  { to: "/approve", name: "Approve", Icon: PaperPlaneTiltIcon },
  { to: "/inbox", name: "Inbox", Icon: ChatCircleIcon },
  { to: "/deals", name: "Deals", Icon: HandshakeIcon },
] as const

/** The pages under More. */
export const MORE_PAGES = [
  { to: "/more/settings", name: "Settings", Icon: GearIcon },
  { to: "/more/devices", name: "Sign-in and devices", Icon: DevicesIcon },
  { to: "/more/notifications", name: "Notifications", Icon: BellIcon },
  { to: "/more/jobs", name: "Jobs", Icon: StackIcon },
  { to: "/more/costs", name: "Costs", Icon: CoinsIcon },
] as const

/** Listed with a "Coming" badge: no page yet, so no link. */
export const COMING = [
  { name: "Proof pages", Icon: FileTextIcon },
  { name: "Public audit", Icon: GlobeIcon },
] as const
