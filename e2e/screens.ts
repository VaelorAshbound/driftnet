// Every route the app has, with the status and title it answers. a11y.spec.ts
// runs axe on each, and fails when a route is missing here; shell.spec.ts
// checks the ones inside the app's frame.
export type Screen = {
  status: number
  title: string
  /** Inside the frame: the screen's name (its h1), and its tab if it is one. */
  frame?: { name: string; tab?: boolean }
}

const tab = (name: string): Screen => ({
  status: 200,
  title: `${name} · Driftnet`,
  frame: { name, tab: true },
})
const missing: Screen = {
  status: 404,
  title: "Page not found · Driftnet",
  frame: { name: "Page not found" },
}

export const SCREENS: Record<string, Screen> = {
  "/": tab("Today"),
  "/leads": tab("Leads"),
  "/approve": tab("Approve"),
  "/inbox": tab("Inbox"),
  "/deals": tab("Deals"),
  // No such page: at the top, and under a tab.
  "/no-such-page": missing,
  "/leads/no-such-page": missing,
  // DN-7, in production since DN-32 (shows this device's readings only).
  "/dev/device": { status: 200, title: "Device · Driftnet" },
  // DN-13: the component kit is dev only, so the build answers 404.
  "/dev/kit": missing,
  // DN-9: the push spike page (renders in the browser: "data-only").
  "/spike/push": { status: 200, title: "Push test · Driftnet" },
}

export const TABS = Object.entries(SCREENS).flatMap(([path, { frame }]) =>
  frame?.tab ? [{ path, name: frame.name }] : []
)
