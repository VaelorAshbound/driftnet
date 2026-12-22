import { type Click, withKey } from "./click"

type LinkClick = Click & { currentTarget: { href: string } }
type Page = {
  /** Every current browser has it since January 2026; older ones don't. */
  navigation?:
    | {
        entries(): readonly { url: string | null; key: string }[]
        currentEntry: { index: number } | null
        traverseTo(key: string): {
          committed?: Promise<unknown>
          finished?: Promise<unknown>
        }
      }
    | undefined
}

/**
 * The back arrow is a link to the page above. When that is also the page
 * you came from, it goes back to it instead of opening it once more, so the
 * phone's own back button never walks through the same page twice. Where
 * the browser can't tell, it stays a link.
 */
export function goBack(click: LinkClick, page: Page = window) {
  if (withKey(click)) return
  const { navigation } = page
  const here = navigation?.currentEntry?.index ?? 0
  const before = navigation?.entries()[here - 1]
  if (!navigation || !before?.url) return
  if (pathOf(before.url) !== pathOf(click.currentTarget.href)) return
  click.preventDefault()
  // To that very page: pressed twice at once, history.back() goes two back,
  // out of the app even. The browser then drops one of the two: no error.
  const { committed, finished } = navigation.traverseTo(before.key)
  for (const step of [committed, finished]) step?.catch(() => null)
}

const pathOf = (url: string) => new URL(url).pathname
