import type { CDPSession, FrameLocator, Page } from "@playwright/test"
import type { BrowserCommand } from "vite-plus/test/node"

// Commands the browser tests call (vitest.browser.config.ts). They run in
// Node and drive Playwright, for what the page can't do itself: hold the
// mouse down, and switch the media features the phone's settings switch.

type Media = {
  forcedColors?: "active" | "none" | null
  contrast?: "more" | "no-preference" | null
  reducedMotion?: "reduce" | "no-preference"
  /** null: back to the browser's own. */
  colorScheme?: "light" | "dark" | null
}

function playwrightOf(context: Parameters<BrowserCommand>[0]) {
  if (context.provider.name !== "playwright")
    throw new Error(`needs Playwright, not ${context.provider.name}`)
  return context as typeof context & { page: Page; iframe: FrameLocator }
}

/** Forced colours, more contrast or a colour scheme, as the phone's settings ask. */
export const emulateMedia: BrowserCommand<[media: Media]> = async (
  context,
  media
) => {
  await playwrightOf(context).page.emulateMedia(media)
}

const sessions = new WeakMap<Page, CDPSession>()

/**
 * prefers-reduced-transparency, which Playwright's emulateMedia lacks: set
 * through Chrome's DevTools protocol. false puts the browser's own back.
 */
export const reduceTransparency: BrowserCommand<[reduce: boolean]> = async (
  context,
  reduce
) => {
  const { page } = playwrightOf(context)
  // One session per page: another session's empty list would not clear it.
  const cdp = sessions.get(page) ?? (await page.context().newCDPSession(page))
  sessions.set(page, cdp)
  await cdp.send("Emulation.setEmulatedMedia", {
    features: reduce
      ? [{ name: "prefers-reduced-transparency", value: "reduce" }]
      : [],
  })
}

/** Moves the mouse onto the element and presses, without letting go. */
export const pressDown: BrowserCommand<[selector: string]> = async (
  context,
  selector
) => {
  const { iframe, page } = playwrightOf(context)
  const box = await iframe.locator(selector).boundingBox()
  if (!box) throw new Error(`pressDown: ${selector} is not drawn`)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
}

/** Lets go of the mouse button. */
export const release: BrowserCommand<[]> = async (context) => {
  await playwrightOf(context).page.mouse.up()
}

declare module "vitest/browser" {
  interface BrowserCommands {
    emulateMedia: (media: Media) => Promise<void>
    reduceTransparency: (reduce: boolean) => Promise<void>
    pressDown: (selector: string) => Promise<void>
    release: () => Promise<void>
  }
}
