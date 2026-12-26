import type { ConsoleMessage, Page } from "@playwright/test"

/** Loaded and hydrated: before that, a link is a full page load. */
export async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState("networkidle")
}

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
const page = (name: string): Screen => ({
  status: 200,
  title: `${name} · Driftnet`,
  frame: { name },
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
  "/more": page("More"),
  "/more/settings": page("Settings"),
  // One of its sections (settings.spec.ts opens one that isn't).
  "/more/settings/identity": page("Identity"),
  "/more/devices": page("Sign-in and devices"),
  "/more/notifications": page("Notifications"),
  "/more/jobs": page("Jobs"),
  // As it stands here: no run has that id.
  "/more/jobs/$runId": page("Job run"),
  "/more/costs": page("Costs"),
  // No such page: at the top, under a tab, and under More.
  "/no-such-page": missing,
  // As it stands here: no lead has that id.
  "/leads/0193c7d2-8a4e-7c31-9b52-6f0d3e1a7b48": page("Lead"),
  "/leads/no-such-page": missing,
  "/more/no-such-page": missing,
  // DN-17: outside the frame, with Turnstile.
  "/sign-in": { status: 200, title: "Sign in · Driftnet" },
  // DN-19: where the links in our mails lead, for anyone.
  "/reset-password": { status: 200, title: "Set a new password · Driftnet" },
  "/confirm-email": { status: 200, title: "Change your email · Driftnet" },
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

/** No lead has the id above: the browser logs our API's 404 for it. */
export const isNoLead = (path: string, said: ConsoleMessage) =>
  path.startsWith("/leads/") &&
  /\/api\/rpc\/leads\/lead\/(get|timeline)$/.test(said.location().url) &&
  said.text().includes("404")
