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
  type Icon,
  type IconProps,
  PaperPlaneTiltIcon,
  StackIcon,
} from "@phosphor-icons/react"
import type { COMING, MORE_PAGES, TABS } from "./places"

type Place =
  | (typeof TABS)[number]["to"]
  | (typeof MORE_PAGES)[number]["to"]
  | (typeof COMING)[number]["name"]

/** By address, or by name for a place that has none yet. */
export const PLACE_ICONS: Record<Place, Icon> = {
  "/": HouseIcon,
  "/leads": CrosshairIcon,
  "/approve": PaperPlaneTiltIcon,
  "/inbox": ChatCircleIcon,
  "/deals": HandshakeIcon,
  "/more/settings": GearIcon,
  "/more/devices": DevicesIcon,
  "/more/notifications": BellIcon,
  "/more/jobs": StackIcon,
  "/more/costs": CoinsIcon,
  "Proof pages": FileTextIcon,
  "Public audit": GlobeIcon,
}

/**
 * The icon of a place (places.ts). Not in that list: every page has the
 * list, the sign-in page too, which draws none of these. Take one of them
 * from here everywhere: an icon that some page imports by itself becomes a
 * file of its own, and ten small files take twice the bytes of one (DN-41).
 */
export function PlaceIcon({ of, ...props }: { of: Place } & IconProps) {
  const Icon = PLACE_ICONS[of]
  return <Icon {...props} />
}
