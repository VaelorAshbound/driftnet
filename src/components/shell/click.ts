/** A click on a link, as much of it as the shell's own handlers read. */
export type Click = Pick<
  MouseEvent,
  "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "preventDefault"
>

/** Held with a click, a key asks the browser for its own thing (a new tab, a
 *  window, a download): never ours to take over. */
export const withKey = (click: Click) =>
  click.altKey || click.ctrlKey || click.metaKey || click.shiftKey
