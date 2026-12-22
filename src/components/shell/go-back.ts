type Click = Pick<
  MouseEvent,
  "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "preventDefault"
> & { currentTarget: { href: string } }
type Page = {
  /** Every current browser has it since January 2026; older ones don't. */
  navigation?:
    | {
        entries(): readonly { url: string | null }[]
        currentEntry: { index: number } | null
      }
    | undefined
  history: { back(): void }
}

/**
 * The back arrow is a link to the page above. When that is also the page
 * you came from, it goes back to it instead of opening it once more, so the
 * phone's own back button never walks through the same page twice. Where
 * the browser can't tell, it stays a link.
 */
export function goBack(click: Click, page: Page = window) {
  if (click.altKey || click.ctrlKey || click.metaKey || click.shiftKey) return
  const { navigation } = page
  const here = navigation?.currentEntry?.index ?? 0
  const before = navigation?.entries()[here - 1]?.url
  if (!before || pathOf(before) !== pathOf(click.currentTarget.href)) return
  click.preventDefault()
  page.history.back()
}

const pathOf = (url: string) => new URL(url).pathname
