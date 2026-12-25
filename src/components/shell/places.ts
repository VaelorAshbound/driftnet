import { ListIcon } from "@phosphor-icons/react"

// Where you can go (docs/design/screens.md §1), in order: the tab bar, the
// menu and the More page all read it, so they can't list different places.
// Their icons are in place-icon.tsx.

/** The five tabs. */
export const TABS = [
  { to: "/", name: "Today" },
  { to: "/leads", name: "Leads" },
  { to: "/approve", name: "Approve" },
  { to: "/inbox", name: "Inbox" },
  { to: "/deals", name: "Deals" },
] as const

/** The page that lists the rest. */
export const MORE = { to: "/more", name: "More", Icon: ListIcon } as const

/** Two of the pages under More, which have pages of their own. */
export const JOBS = { to: "/more/jobs", name: "Jobs" } as const

export const SETTINGS = {
  to: "/more/settings",
  name: "Settings",
} as const

/** The pages under More, in its groups. */
export const MORE_GROUPS = [
  {
    name: "Account",
    pages: [
      SETTINGS,
      { to: "/more/devices", name: "Sign-in and devices" },
      { to: "/more/notifications", name: "Notifications" },
    ],
  },
  {
    name: "Engine",
    pages: [JOBS, { to: "/more/costs", name: "Costs" }],
  },
] as const
export const MORE_PAGES = MORE_GROUPS.flatMap((group) => [...group.pages])

/** Listed with a "Coming" badge: no page yet, so no link. */
export const COMING = [
  { name: "Proof pages" },
  { name: "Public audit" },
] as const

/** A row of one: a screen reader hears "Proof pages, coming" in one piece.
 *  Its name and its badge were two stops, and a list item can't be named
 *  (DN-44). `img` is the role that makes one thing of what is in it. */
export const coming = (name: string) =>
  ({ role: "img", "aria-label": `${name}, coming` }) as const
