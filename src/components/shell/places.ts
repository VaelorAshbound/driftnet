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
  ListIcon,
  PaperPlaneTiltIcon,
  StackIcon,
} from "@phosphor-icons/react"

// Where you can go (docs/design/screens.md §1), in order: the tab bar, the
// menu and the More page all read it, so they can't list different places.

/** The five tabs. */
export const TABS = [
  { to: "/", name: "Today", Icon: HouseIcon },
  { to: "/leads", name: "Leads", Icon: CrosshairIcon },
  { to: "/approve", name: "Approve", Icon: PaperPlaneTiltIcon },
  { to: "/inbox", name: "Inbox", Icon: ChatCircleIcon },
  { to: "/deals", name: "Deals", Icon: HandshakeIcon },
] as const

/** The page that lists the rest. */
export const MORE = { to: "/more", name: "More", Icon: ListIcon } as const

/** Two of the pages under More, which have pages of their own. */
export const JOBS = { to: "/more/jobs", name: "Jobs", Icon: StackIcon } as const

export const SETTINGS = {
  to: "/more/settings",
  name: "Settings",
  Icon: GearIcon,
} as const

/** The pages under More, in its groups. */
export const MORE_GROUPS = [
  {
    name: "Account",
    pages: [
      SETTINGS,
      { to: "/more/devices", name: "Sign-in and devices", Icon: DevicesIcon },
      { to: "/more/notifications", name: "Notifications", Icon: BellIcon },
    ],
  },
  {
    name: "Engine",
    pages: [JOBS, { to: "/more/costs", name: "Costs", Icon: CoinsIcon }],
  },
] as const
export const MORE_PAGES = MORE_GROUPS.flatMap((group) => [...group.pages])

/** Listed with a "Coming" badge: no page yet, so no link. */
export const COMING = [
  { name: "Proof pages", Icon: FileTextIcon },
  { name: "Public audit", Icon: GlobeIcon },
] as const
