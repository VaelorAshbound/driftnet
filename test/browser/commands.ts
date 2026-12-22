import type { CDPSession, FrameLocator, Page } from "@playwright/test"
import type { BrowserCommand } from "vite-plus/test/node"

// Commands the browser tests call (vitest.browser.config.ts). They run in
// Node and drive Playwright, for what the page can't do itself: hold the
// mouse down, and switch the media features the phone's settings switch.

type Media = {
  forcedColors?: "active" | "none" | null
  contrast?: "more" | "no-preference" | null
  reducedMotion?: "reduce" | "no-preference"
  colorScheme?: "light" | "dark" | null
}

function playwrightOf(context: Parameters<BrowserCommand>[0]) {
  if (context.provider.name !== "playwright")
    throw new Error(`needs Playwright, not ${context.provider.name}`)
  return context as typeof context & { page: Page; iframe: FrameLocator }
}

/**
 * Forced colours, more contrast or a colour scheme, as the phone's settings
 * ask. null puts the browser's own back.
 */
export const emulateMedia: BrowserCommand<[media: Media]> = async (
  context,
  media
) => {
  await playwrightOf(context).page.emulateMedia(media)
}

const sessions = new WeakMap<Page, CDPSession>()

async function cdpOf(page: Page) {
  // One session per page: another session's empty list would not clear it.
  const cdp = sessions.get(page) ?? (await page.context().newCDPSession(page))
  sessions.set(page, cdp)
  return cdp
}

type Insets = { top: number; right: number; bottom: number; left: number }

/**
 * The phone's safe areas (notch, camera, gesture bar) as env(safe-area-
 * inset-*), through Chrome's DevTools protocol. Zeros put none back.
 */
export const safeAreaInsets: BrowserCommand<[insets: Insets]> = async (
  context,
  insets
) => {
  const cdp = await cdpOf(playwrightOf(context).page)
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets })
}

/**
 * prefers-reduced-transparency, which Playwright's emulateMedia lacks: set
 * through Chrome's DevTools protocol. false puts the browser's own back.
 */
export const reduceTransparency: BrowserCommand<[reduce: boolean]> = async (
  context,
  reduce
) => {
  const cdp = await cdpOf(playwrightOf(context).page)
  await cdp.send("Emulation.setEmulatedMedia", {
    features: reduce
      ? [{ name: "prefers-reduced-transparency", value: "reduce" }]
      : [],
  })
}

const pressedAt = new WeakMap<Page, { x: number; y: number }>()

/** Moves the mouse onto the element and presses, without letting go. */
export const pressDown: BrowserCommand<[selector: string]> = async (
  context,
  selector
) => {
  const { iframe, page } = playwrightOf(context)
  const box = await iframe.locator(selector).boundingBox()
  if (!box) throw new Error(`pressDown: ${selector} is not drawn`)
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  pressedAt.set(page, at)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
}

/**
 * Moves the pressed mouse by (dx, dy) from where pressDown pressed, in
 * `steps` moves, as a finger drags.
 */
export const moveMouse: BrowserCommand<
  [dx: number, dy: number, steps?: number]
> = async (context, dx, dy, steps = 10) => {
  const { page } = playwrightOf(context)
  const from = pressedAt.get(page)
  if (!from) throw new Error("moveMouse: call pressDown first")
  await page.mouse.move(from.x + dx, from.y + dy, { steps })
}

/** Lets go of the mouse button. */
export const release: BrowserCommand<[]> = async (context) => {
  await playwrightOf(context).page.mouse.up()
}

/**
 * One finger from the middle of the element, `dy` px down (up when under 0),
 * as real touches: the page scrolls or a sheet follows, as on the phone.
 */
export const touchDrag: BrowserCommand<[selector: string, dy: number]> = async (
  context,
  selector,
  dy
) => {
  const { iframe, page } = playwrightOf(context)
  const box = await iframe.locator(selector).boundingBox()
  if (!box) throw new Error(`touchDrag: ${selector} is not drawn`)
  const cdp = await cdpOf(page)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const touch = (type: "touchStart" | "touchMove", moved: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: [{ x, y: y + moved }],
    })
  await touch("touchStart", 0)
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", (dy * step) / 10)
    await page.waitForTimeout(16)
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

declare module "vitest/browser" {
  interface BrowserCommands {
    emulateMedia: (media: Media) => Promise<void>
    reduceTransparency: (reduce: boolean) => Promise<void>
    pressDown: (selector: string) => Promise<void>
    moveMouse: (dx: number, dy: number, steps?: number) => Promise<void>
    release: () => Promise<void>
    touchDrag: (selector: string, dy: number) => Promise<void>
    safeAreaInsets: (insets: Insets) => Promise<void>
  }
}
