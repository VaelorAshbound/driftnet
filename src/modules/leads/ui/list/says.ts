// What the Leads list says over the page: the last decision, with Undo.
import { toast } from "#/components/ui/toast"

const LAST = "leads-last"
const ADDED = "leads-added"
const LOOKS_MS = 100

export type Say = {
  /** The last decision. One message whose words change: three quick ones
   *  don't pile up. */
  done(title: string, name: string, undo: () => void): void
  /** With `open`: about a lead that is there, with a button to it. */
  tell(title: string, description: string, open?: () => void): void
  /** The last decision can't be taken back any more. */
  close(): void
}

/** The app's messages load after the page. On a slow connection the first
 *  decision can be sooner, and its Undo would be lost. */
export function sayWith(
  { add, close }: Pick<typeof toast, "add" | "close">,
  isThere: () => boolean
): Say {
  let looking: ReturnType<typeof setInterval> | undefined
  let waiting: Parameters<typeof add>[0][] = []
  const stop = () => {
    clearInterval(looking)
    looking = undefined
  }
  const say = (message: Parameters<typeof add>[0]) => {
    waiting = [...waiting.filter(({ id }) => id !== message.id), message]
    const look = () => {
      if (!isThere()) return
      stop()
      for (const one of waiting.splice(0)) add(one)
    }
    look()
    if (waiting.length > 0) looking ??= setInterval(look, LOOKS_MS)
  }
  let nth = 0
  return {
    done: (title, description, undo) =>
      say({
        id: LAST,
        title,
        description,
        actionProps: { children: "Undo", onClick: undo },
      }),
    tell: (title, description, open) => {
      if (!open) return say({ id: `leads-${(nth += 1)}`, title, description })
      const onClick = () => {
        close(ADDED)
        open()
      }
      const actionProps = { children: "Open", onClick }
      say({ id: ADDED, title, description, actionProps })
    },
    close: () => {
      waiting = waiting.filter(({ id }) => id !== LAST)
      if (waiting.length === 0) stop()
      close(LAST)
    },
  }
}

export const sayInToast = sayWith(
  toast,
  () => document.querySelector('[data-slot="toast-viewport"]') !== null
)
