/** A press that asks for the browser's menu, as much of it as is read here. */
type MenuPress = {
  /** React's type is a MouseEvent; the browsers send a PointerEvent. */
  nativeEvent: object
  target: unknown
  preventDefault: () => void
}

/**
 * A finger or a pen held on one of the app's own links opens no browser menu
 * ("Copy link address", "Download link"): in an installed app a tab is a
 * button (the owner, DN-14). The mouse's and the keyboard's menu stay, with
 * "Open in new tab"; so does the finger's on a link that leaves the app and
 * on text, which there is a reason to copy. Letting go after a long press is
 * no click, so nothing opens then either. iOS and dragging: app.css.
 */
export function noMenuOnHold(press: MenuPress, origin = location.origin) {
  const { nativeEvent } = press
  const pointer = "pointerType" in nativeEvent && nativeEvent.pointerType
  if (pointer !== "touch" && pointer !== "pen") return
  const link = (press.target as Element).closest<HTMLAnchorElement>("a[href]")
  if (link?.origin === origin) press.preventDefault()
}
