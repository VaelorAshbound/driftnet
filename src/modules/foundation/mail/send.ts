// Sends one mail through Resend (DN-19, ADR 0010). Whoever asks goes on
// whether it went out or not: the log tells.
import { z } from "zod"
import { timedFetch } from "../http/fetch.ts"
import { log } from "../log.ts"
import type { Mail } from "./messages.ts"
import { renderMail } from "./render.tsx"

export type MailConfig = {
  /** RESEND_API_KEY, MAIL_FROM and RESEND_URL (env.ts). */
  apiKey?: string | undefined
  from?: string | undefined
  /** Another Resend, in end-to-end tests. */
  url?: string | undefined
}

/** How the rest of the app sends mail (src/server.ts). */
export type Mailer = {
  /** Whether it went out. */
  send: (to: string, mail: Mail) => Promise<boolean>
  /** Goes on with it after the answer. */
  later: (work: Promise<unknown>) => void
}

const RESEND = "https://api.resend.com"
const PATIENCE_MS = 10_000
const TRIES = 2

/** RESEND_URL is for the tests' stand-in on this machine. Whoever got to set
 *  it in production would read the key and every link. */
const isHere = (url: string) =>
  ["localhost", "127.0.0.1"].includes(URL.parse(url)?.hostname ?? "")

const Sent = z.object({ id: z.string() })
/** Its message can hold the address; its name is one of a few. */
const Refusal = z.object({ name: z.string().regex(/^[a-z_]{1,60}$/) })

type Outcome =
  | { messageId: string }
  | { reason: string; status?: number; again: boolean }

async function attempt(request: Request): Promise<Outcome> {
  try {
    const response = await timedFetch("resend", request)
    const { status } = response
    const body: unknown = await response.json().catch(() => undefined)
    const sent = Sent.safeParse(body)
    if (response.ok && sent.success) return { messageId: sent.data.id }
    return {
      reason: Refusal.safeParse(body).data?.name ?? "unknown",
      status,
      again: status === 429 || status >= 500,
    }
  } catch {
    // timedFetch has logged why.
    return { reason: "no-answer", again: true }
  }
}

/** Whether Resend took it. Never throws. */
export async function sendMail(
  { apiKey, from, url }: MailConfig,
  to: string,
  mail: Mail
): Promise<boolean> {
  const { template, subject } = mail
  const failed = (why: { reason: string; status?: number | undefined }) => {
    log.error("foundation.mail.failed", { template, ...why })
    return false
  }
  if (!apiKey || !from) return failed({ reason: "not-set-up" })
  const resend = url && isHere(url) ? url : RESEND
  const body = JSON.stringify({ from, to: [to], subject, ...renderMail(mail) })
  // The same for both tries: Resend sends a mail with it only once, for a day.
  const hour = new Date().toISOString().slice(0, 13)
  const key = mail.hourly ? `${template}/${hour}` : crypto.randomUUID()
  for (let tried = 1; ; tried += 1) {
    const outcome = await attempt(
      new Request(`${resend}/emails`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "idempotency-key": key,
          "user-agent": "driftnet",
        },
        body,
        signal: AbortSignal.timeout(PATIENCE_MS),
      })
    )
    if ("messageId" in outcome) {
      const { messageId } = outcome
      log.info("foundation.mail.sent", { template, messageId })
      return true
    }
    const { again, ...why } = outcome
    if (!again || tried === TRIES) return failed(why)
  }
}
