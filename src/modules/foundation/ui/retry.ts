import { type Click, withKey } from "#/components/shell/click"
import { focusScreen, type Focusable } from "#/components/shell/focus"

type Screen = {
  router: { invalidate(): Promise<unknown> }
  /** Already at it: another tap does nothing. */
  busy: boolean
  /** Its loader failed, so running that again can help. */
  inPlace: boolean
}
type Page = {
  activeElement: unknown
  body: unknown
  querySelector(selector: string): Focusable | null
}

/**
 * Retry on the error card (route-error.tsx). It is a link to the same page,
 * so without us it reloads: right for a crash while drawing, or a code file
 * that didn't arrive, which need fresh code. A failed loader runs again in
 * place. The card, and focus with it, goes when the answer comes, so focus
 * moves to the screen, or back to Retry when it failed again.
 */
export const retry =
  ({ router, busy, inPlace }: Screen) =>
  async (click: Click, page: Page = document) => {
    if (!busy && (!inPlace || withKey(click))) return
    click.preventDefault()
    if (busy) return
    await router.invalidate()
    if (page.activeElement !== page.body) return
    const again = page.querySelector("[data-retry]")
    if (again) again.focus?.()
    else focusScreen(page)
  }

/** A ref for the new card's Retry: it takes over the focus that went with the
 *  old one. Focus anywhere else is yours. */
export function keepFocus(
  link: Focusable | null,
  page: Pick<Page, "activeElement" | "body"> = document
) {
  if (page.activeElement === page.body) link?.focus?.({ preventScroll: true })
}
