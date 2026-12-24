// Turnstile, as the sign-in screen uses it (DN-17): out of sight unless it
// has to ask, and one fresh token for each try at the password.
import { SIGN_IN_ACTION } from "#/lib/turnstile"

/** The options we set (Cloudflare's docs, Turnstile "Widget
 *  configurations"). It gets a new token by itself when one runs out, and
 *  tries again by itself after an error. */
export type WidgetOptions = {
  sitekey: string
  action: string
  appearance: "interaction-only"
  theme: "light" | "dark"
  size: "flexible" | "compact"
  callback(token: string): void
  "expired-callback"(): void
  "before-interactive-callback"(): void
  "after-interactive-callback"(): void
  "unsupported-callback"(): void
  "error-callback"(code: string): boolean
}

/** What Cloudflare's script puts on the window. */
export type Turnstile = {
  render(box: HTMLElement, options: WidgetOptions): string | undefined
  reset(widget: string): void
  remove(widget: string): void
}

/** How long a try waits for a token: a frame that never loads tells nobody
 *  for three quarters of a minute. */
const PATIENCE = 15_000

/** The wide widget needs this much room, or it spills out of the card. */
const WIDE = 300

export type HumanCheck = {
  /** A token to send with one try, as soon as there is one; none when the
   *  check doesn't work. */
  take(): Promise<string | undefined>
  /** After a try that didn't get in: its token is used up. */
  renew(): void
  stop(): void
}

export function humanCheck({
  box,
  dark,
  siteKey,
  load,
  onAsking,
  onFailed,
}: {
  box: HTMLElement
  dark: boolean
  siteKey: string
  load: () => Promise<Turnstile>
  /** It shows its box, for the person to tick, or has its answer. */
  onAsking: (asking: boolean) => void
  onFailed: (why: string) => void
}): HumanCheck {
  let widget: { id: string; turnstile: Turnstile } | undefined
  let token: string | undefined
  let failed = false
  let stopped = false
  let waiting: ((token?: string) => void)[] = []
  let patience: ReturnType<typeof setTimeout> | undefined

  const letGo = (got?: string) => {
    clearTimeout(patience)
    for (const go of waiting) go(got)
    waiting = []
  }
  const fail = (why: string) => {
    if (stopped) return
    failed = true
    onAsking(false)
    onFailed(why)
    letGo()
  }
  const limitTheWait = () => {
    clearTimeout(patience)
    if (waiting.length === 0) return
    // Only this try gives up. The check goes on: on a weak connection its
    // token is there for the next one.
    patience = setTimeout(() => {
      onFailed("no answer")
      letGo()
    }, PATIENCE)
  }
  const options: WidgetOptions = {
    sitekey: siteKey,
    action: SIGN_IN_ACTION,
    appearance: "interaction-only",
    theme: dark ? "dark" : "light",
    size: box.clientWidth < WIDE ? "compact" : "flexible",
    callback(got) {
      failed = false
      if (waiting.length > 0) letGo(got)
      else token = got
    },
    "expired-callback"() {
      token = undefined
    },
    "before-interactive-callback"() {
      // A person takes the time they need.
      clearTimeout(patience)
      onAsking(true)
    },
    "after-interactive-callback"() {
      limitTheWait()
      onAsking(false)
    },
    "unsupported-callback": () => fail("unsupported"),
    "error-callback"(code) {
      fail(code)
      return true
    },
  }
  const start = async () => {
    try {
      const turnstile = await load()
      if (stopped) return
      const id = turnstile.render(box, options)
      if (!id) throw new Error("no widget")
      widget = { id, turnstile }
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error))
    }
  }
  const renew = () => {
    token = undefined
    if (widget) widget.turnstile.reset(widget.id)
    else if (failed) void start()
    failed = false
  }

  void start()
  return {
    take() {
      if (token) {
        const taken = token
        token = undefined
        return Promise.resolve(taken)
      }
      if (failed) renew()
      return new Promise((resolve) => {
        waiting.push(resolve)
        limitTheWait()
      })
    },
    renew,
    stop() {
      stopped = true
      letGo()
      widget?.turnstile.remove(widget.id)
    },
  }
}
