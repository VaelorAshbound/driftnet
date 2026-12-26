// DN-26: what the service worker keeps to read offline, and gives back when
// the network doesn't answer (ADR 0013): the app's pages, as empty
// frames, and the last answers our server gave them. All of it lives in the
// build's own cache: a new version starts without, and the emergency worker
// deletes it with the rest.
import {
  HOLDS_DATA,
  type KeepFailure,
  type KeptAnswer,
  type KeptMessage,
} from "#/lib/kept.ts"
import { isOpenToAll } from "#/lib/sign-in-page.ts"

type Files = readonly (string | { url: string })[]
type Store = Pick<Cache, "match" | "put" | "delete" | "keys">
type Question = {
  data: unknown
  ports: readonly { postMessage(answer: unknown): void }[]
}

const DAY_MS = 24 * 60 * 60_000
/** As long as a sign-in lasts that nobody uses. */
export const KEPT_MS = 7 * DAY_MS
const MOST = { page: 40, answer: 40 }
const MOST_CHARS = 1_000_000
/** A page that hangs would hold up the next version for minutes (DN-60). */
const PAGE_WITHIN = 10_000

/** No route of ours, so nothing else is ever stored or asked for there. */
const PLACE = "/__kept/"
type Kind = keyof typeof MOST
async function addressOf(kind: Kind, key: string) {
  const [name = "", ...asked] = key.split("?")
  // Not what was asked itself: this browser's push address is secret.
  const of = asked.length > 0 ? await hashOf(asked.join("?")) : ""
  return `${PLACE}${kind}?${new URLSearchParams({ name, of }).toString()}`
}
async function hashOf(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const hash = await crypto.subtle.digest("SHA-256", bytes)
  const hex = (byte: number) => byte.toString(16).padStart(2, "0")
  return Array.from(new Uint8Array(hash), hex).join("")
}

const AT = "x-kept-at"
const atOf = (response: Response) => Number(response.headers.get(AT))
const isWithin = (response: Response | undefined, ms: number) =>
  response !== undefined && Date.now() - atOf(response) < ms

export function keeper({
  open,
  files,
  ask = (path) =>
    fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(PAGE_WITHIN),
    }),
  isReplaced = () => false,
}: {
  open: () => Promise<Store>
  files: Files
  ask?: (path: string) => Promise<Response>
  /** Whether a newer worker waits for this one to have nothing left to do. */
  isReplaced?: () => boolean
}) {
  const names = new Set(
    files.map((file) => (typeof file === "string" ? file : file.url))
  )
  /** Goes up when all is forgotten: what is on its way then comes too late. */
  let life = 0

  /** One after the other, as they were asked for: a cache promises nothing
   *  about two at once. */
  let last: Promise<unknown> = Promise.resolve()
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const mine = last.then(work)
    last = mine.catch(() => undefined)
    return mine
  }

  async function put(
    kind: Kind,
    key: string,
    { body, at }: KeptAnswer,
    headers = new Headers()
  ) {
    const store = await open()
    headers.set(AT, String(Math.min(at, Date.now())))
    await store.put(await addressOf(kind, key), new Response(body, { headers }))
    // In the order they came: the first are the oldest.
    const kept = (await store.keys()).filter(({ url }) =>
      new URL(url).pathname.endsWith(PLACE + kind)
    )
    const over = kept.slice(0, Math.max(0, kept.length - MOST[kind]))
    for (const request of over) await store.delete(request)
  }

  const get = (kind: Kind, key: string, within = KEPT_MS) =>
    inTurn(async () => {
      const kept = await (await open()).match(await addressOf(kind, key))
      return isWithin(kept, within) ? kept : undefined
    })

  const drop = (isGone: (url: URL, kept?: Response) => boolean) =>
    inTurn(async () => {
      const store = await open()
      for (const request of await store.keys()) {
        const url = new URL(request.url)
        if (!url.pathname.startsWith(PLACE)) continue
        if (isGone(url, await store.match(request))) await store.delete(request)
      }
    })

  async function keepPages(paths: readonly string[], entry: string) {
    const mine = life
    await drop((_, kept) => !isWithin(kept, KEPT_MS))
    for (const path of paths) {
      // The newer one, the emergency one too, takes over only after this
      // work, and starts with nothing kept (DN-60).
      if (isReplaced()) return
      if (isOpenToAll(path) || (await get("page", path, DAY_MS))) continue
      const response = await ask(path)
      const { ok, redirected, headers } = response
      const html = await response.text()
      // Signed out, not there, or already another build's.
      if (!ok || redirected || !html.includes(entry)) continue
      // Our server gives this worker none with data (server/first-leads.ts).
      if (headers.has(HOLDS_DATA)) continue
      const page = { body: html, at: Date.now() }
      await inTurn(async () => {
        if (mine === life) await put("page", path, page, new Headers(headers))
      })
    }
  }

  /** The page is told what went wrong: it reports it (sw.* has no way to
   *  our log). No connection, or a slow one, is nothing wrong. */
  const failureOf = (work: Promise<unknown>): Promise<KeepFailure> =>
    work.then(
      () => null,
      (error: Error) =>
        error instanceof TypeError || error.name === "TimeoutError"
          ? null
          : error.name
    )

  return {
    /** What a page asks or tells. */
    async hear({ data, ports: [port] }: Question): Promise<void> {
      const message = data as KeptMessage | null
      if (message && "entry" in message && !names.has(message.entry)) {
        port?.postMessage(null)
        return
      }
      switch (message?.type) {
        case "KEEP_PAGES": {
          const failure = await failureOf(
            keepPages(message.paths, message.entry)
          )
          port?.postMessage(failure)
          break
        }
        case "KEEP_ANSWER": {
          const { key, body } = message
          const failure =
            body.length > MOST_CHARS
              ? null
              : await failureOf(inTurn(() => put("answer", key, message)))
          port?.postMessage(failure)
          break
        }
        case "GIVE_ANSWER": {
          const kept = await get("answer", message.key)
          const answer: KeptAnswer | null = kept
            ? { body: await kept.text(), at: atOf(kept) }
            : null
          port?.postMessage(answer)
          break
        }
        case "DROP_ANSWERS":
          await drop(
            ({ pathname, searchParams }) =>
              pathname === `${PLACE}answer` &&
              (searchParams.get("name") ?? "").startsWith(`${message.group}/`)
          )
          break
        case "FORGET":
          life += 1
          await drop(() => true)
          port?.postMessage(null)
          break
        default:
      }
    },
    /** The page kept for this address, whatever its query. */
    page: async (url: string) => get("page", new URL(url).pathname),
  }
}

/**
 * Answers a page load of a device that says it is offline: any other goes to
 * the network without passing here, so a fix reaches every phone (ADR 0002).
 * It can be wrong (behind some VPNs), so the network is asked first here too.
 * `clear`: an emergency deploy's page says that everything has to go, which
 * the browser doesn't hear when a worker passes the page on.
 */
export async function answerNavigation(
  request: Request,
  {
    page,
    clear,
    load = fetch,
  }: {
    page: (url: string) => Promise<Response | undefined>
    clear: () => Promise<void>
    load?: (request: Request) => Promise<Response>
  }
): Promise<Response> {
  let response: Response
  try {
    response = await load(request)
  } catch {
    // Without a cache, or with a broken one, there is still this.
    const kept = await page(request.url).catch(() => undefined)
    return kept ?? notKept()
  }
  // Whatever comes of that: the page itself has to arrive.
  if (response.headers.has("clear-site-data"))
    await clear().catch(() => undefined)
  return response
}

/** A page of its own: none of the app's files may be there. No script; its
 *  one style has this answer's nonce. */
export function notKept(): Response {
  const nonce = crypto.randomUUID()
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>Offline · Driftnet</title>
<style nonce="${nonce}">
:root { color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif; background: light-dark(#eef0f6, #0b0c10); color: light-dark(#16171c, #f3f3f6) }
body { margin: 0; min-height: 100dvh; display: grid; place-items: center }
main { max-width: 24rem; padding: 1.5rem; text-align: center }
h1 { font-size: 1.5rem; line-height: 1.25; margin: 0 0 .5rem }
p { margin: 0 0 1.5rem; text-wrap: pretty }
a { display: grid; place-items: center; min-height: 3rem; border-radius: 1.5rem; color: inherit; font-weight: 600 }
a:first-of-type { background: light-dark(#16171c, #f3f3f6); color: light-dark(#fff, #16171c); text-decoration: none }
a:focus-visible { outline: 3px solid; outline-offset: 3px }
</style>
</head>
<body>
<main>
<h1>You’re offline</h1>
<p>This screen isn’t kept on this device. It opens once you have a connection.</p>
<a href="">Try again</a>
<a href="/">Go to Today</a>
</main>
</body>
</html>`
  return new Response(html, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  })
}
