// The leads that the page /leads brings with it (DN-98, ADR 0017).
import { log, readSession } from "#/modules/foundation"
import { readFirstLeads } from "#/modules/leads"
import type { FirstLeads } from "#/modules/leads/contract"
import { SOURCES } from "./leads"

export type Asked = Pick<FirstLeads, "view" | "sourceId">
type Config = Parameters<typeof readSession>[0]
type Deps = Config & { waitMs?: number; giveUpMs?: number }

/** An awake database is quicker. One that sleeps doesn't hold the page up. */
const WAIT_MS = 150
/** From then on the list asks itself, and can say what is wrong. */
const GIVE_UP_MS = 4000

/** Somebody opens the page itself: not inside another one, and not before
 *  they tap. A script can't say that of its request, and neither can the
 *  service worker of its own: what it keeps is without leads. */
const isOpened = ({ headers }: Request) =>
  headers.get("sec-fetch-mode") === "navigate" &&
  headers.get("sec-fetch-dest") === "document" &&
  !headers.has("sec-purpose")

/** The answer, or "late" when it takes longer than this. */
async function within<T>(ms: number, answer: Promise<T>): Promise<T | "late"> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<"late">((done) => {
    timer = setTimeout(done, ms, "late")
  })
  const first = await Promise.race([answer, late])
  clearTimeout(timer)
  return first
}

/** `ready`: in the first piece of the page. `later`: after it, if they come.
 *  Neither: the list asks for them itself, as it does in the browser. */
export async function firstLeads(
  { waitMs = WAIT_MS, giveUpMs = GIVE_UP_MS, ...config }: Deps,
  request: Request,
  asked: Asked
): Promise<{ ready?: FirstLeads; later?: Promise<FirstLeads | undefined> }> {
  if (!isOpened(request)) return {}
  const answer = read(config, request, asked)
  const ready = await within(waitMs, answer)
  if (ready === "late") return { later: orNone(within(giveUpMs, answer)) }
  return ready ? { ready } : {}
}

async function orNone(answer: Promise<FirstLeads | undefined | "late">) {
  const later = await answer
  if (later !== "late") return later
  log.error("leads.page.failed", { error: new Error("No answer in time") })
  return undefined
}

async function read(
  config: Config,
  request: Request,
  asked: Asked
): Promise<FirstLeads | undefined> {
  try {
    const { session } = await readSession(config, request, { isRenewed: false })
    if (!session) return undefined
    return await readFirstLeads({ db: config.db, sources: SOURCES }, asked)
  } catch (error) {
    log.error("leads.page.failed", { error })
    return undefined
  }
}
