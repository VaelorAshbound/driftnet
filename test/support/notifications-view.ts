import type { PushView } from "#/modules/foundation/contract"
import type {
  Device,
  NotificationsState,
} from "#/modules/foundation/ui/notifications/notifications-page.ts"

const device = (id: string, label: string, isThis = false): Device => ({
  id,
  label,
  createdAt: new Date(`2026-12-0${id}T10:00:00Z`),
  isThis,
})
export const PHONE = device("1", "Chrome on Android", true)
export const LAPTOP = device("2", "Firefox on Linux")
export const OLD = device("3", "Edge on Windows")

export const VIEW: PushView = {
  devices: [PHONE, LAPTOP, OLD],
  mutedKinds: ["system"],
  version: 1,
  quietHours: { start: "22:00", end: "07:00", timeZone: "UTC" },
  quietUntil: null,
}
const STAYS = { subscribed: { kind: "subscribed", endpoint: "" } } as const
const without: PushView = { ...VIEW, devices: [LAPTOP] }

/** Every state of the screen, by what docs/design/screens.md calls it. */
export const STATES = {
  on: { view: VIEW, standing: STAYS.subscribed },
  "not asked": { view: { ...without, devices: [] }, standing: { kind: "off" } },
  blocked: { view: without, standing: { kind: "blocked" } },
  "not supported": { view: without, standing: { kind: "unsupported" } },
  "stopped working": { view: without, standing: STAYS.subscribed },
  "one removed": {
    view: { ...VIEW, devices: [PHONE, OLD] },
    standing: STAYS.subscribed,
    removed: [LAPTOP],
    said: { card: "others", text: "Firefox on Linux gets nothing any more." },
  },
  "changed elsewhere": {
    view: { ...VIEW, quietUntil: new Date("2026-12-25T07:00:00Z") },
    standing: STAYS.subscribed,
    said: {
      card: "kinds",
      text: "These changed on another device. You’re seeing the newest.",
    },
  },
  offline: { view: VIEW, standing: STAYS.subscribed, offline: true },
  "at it": { view: VIEW, standing: STAYS.subscribed, busy: true },
  "didn't load": { failed: true },
  loading: {},
} satisfies Record<string, Partial<NotificationsState>>
export type StateName = keyof typeof STATES
export const stateOf = (name: StateName): Partial<NotificationsState> => ({
  ...STATES[name],
  mutedKinds: ["system"],
})
