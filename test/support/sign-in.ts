import type { PgliteDatabase } from "drizzle-orm/pglite"
import { noJobs } from "./context.ts"
import { beforeAll, beforeEach, vi } from "vite-plus/test"
import { TEST_SECRET_KEY, TOKEN_HEADER } from "#/lib/turnstile.ts"
import { handleAuth, readSession, type Mailer } from "#/modules/foundation"
import type { Mail } from "#/modules/foundation/mail/messages.ts"
import {
  accounts,
  rateLimits,
  sessions,
  twoFactors,
  users,
  verifications,
} from "#/modules/foundation/schema.ts"
import { createApi } from "#/server/api.ts"
import { createOwner, newTotpSecret } from "../../scripts/lib/owner.ts"
import { totp } from "../../scripts/lib/totp.ts"
import { actAsApp, asTableOwner, freshDatabase } from "./database.ts"

export const ORIGIN = "https://app.example.com"
export const authSecret = "a secret for tests only, 0123456789"
export const email = "owner@example.com"
export const password = "correct horse battery"
const totpSecret = newTotpSecret()

export const rightCode = () => totp(totpSecret, Date.now())
export const wrongCode = () => (rightCode() === "000000" ? "000001" : "000000")

/**
 * A database with the owner in it, for a whole test file: hashing the
 * password again for every test would take most of its time. What a test
 * leaves behind goes, and what it changed goes back.
 */
export function useOwner() {
  const owner = {} as { db: PgliteDatabase; backupCodes: string[] }
  let secondStep: typeof twoFactors.$inferSelect | undefined
  let account: typeof accounts.$inferSelect | undefined
  beforeAll(async () => {
    owner.db = await freshDatabase()
    owner.backupCodes = await createOwner(owner.db, {
      email,
      password,
      totpSecret,
      authSecret,
    })
    secondStep = (await owner.db.select().from(twoFactors))[0]
    account = (await owner.db.select().from(accounts))[0]
    await actAsApp()
  })
  beforeEach(async () => {
    siteverify.mockReset()
    siteverify.mockImplementation(() =>
      Response.json({ success: true, hostname: "example.com" })
    )
    vi.stubGlobal("fetch", siteverify)
    for (const table of [sessions, verifications, rateLimits])
      await owner.db.delete(table)
    outbox.length = 0
    mailWorks.now = true
    await asTableOwner(async () => {
      await owner.db.update(users).set({ email, twoFactorEnabled: true })
      await owner.db.update(accounts).set({ ...account })
      await owner.db.update(twoFactors).set({ ...secondStep })
    })
  })
  return owner
}

/** Cloudflare's side of Turnstile: yes to any token, as its test key says. */
export const siteverify =
  vi.fn<(url: string, init: { body: string }) => Response | Promise<Response>>()

/** The mails that went out, and whether Resend takes them. */
export const outbox: (Mail & { to: string })[] = []
export const mailWorks = { now: true }
/** What was left for after the answer. */
const later: Promise<unknown>[] = []
export const mailer: Mailer = {
  async send(to, mail) {
    if (mailWorks.now) outbox.push({ to, ...mail })
    return mailWorks.now
  },
  later: (work) => void later.push(work),
}

type Sent = { headers?: Record<string, string>; body?: string; method?: string }

/** A browser on the app: it keeps the cookies it gets. */
export function openBrowser(
  db: PgliteDatabase,
  ip = "203.0.113.7",
  turnstileSecret: string | undefined = TEST_SECRET_KEY
) {
  const api = createApi({
    hashKey: () => undefined,
    db,
    pingDatabase: async () => undefined,
    mailer,
    jobs: noJobs,
    askAuth: (request, secrets) =>
      handleAuth({ db, mailer, ...secrets }, request),
    readSession: (request, secret) => readSession({ db, secret }, request),
  })
  const env = {
    SIGN_IN_LIMITER: {
      limit: async ({ key }: { key: string }) => {
        limiter.keys.push(key)
        return { success: limiter.allows }
      },
    },
    BETTER_AUTH_SECRET: authSecret,
    TURNSTILE_SECRET_KEY: turnstileSecret,
  }
  const limiter = { allows: true, keys: [] as string[] }
  const jar = new Map<string, string>()
  const send = async (
    path: string,
    { headers, ...init }: Sent = {},
    under = "/api/auth"
  ) => {
    const response = await api.request(
      `${ORIGIN}${under}${path}`,
      {
        method: "POST",
        ...init,
        headers: {
          "content-type": "application/json",
          "sec-fetch-site": "same-origin",
          origin: ORIGIN,
          "cf-connecting-ip": ip,
          [TOKEN_HEADER]: "a token",
          cookie: [...jar].map((pair) => pair.join("=")).join("; "),
          ...headers,
        },
      },
      env
    )
    await Promise.all(later.splice(0))
    for (const line of response.headers.getSetCookie()) {
      const [name = "", value = ""] = line.split(";")[0]?.split("=") ?? []
      if (/max-age=0/i.test(line)) jar.delete(name)
      else jar.set(name, value)
    }
    return response
  }
  const post = (path: string, body: object = {}) =>
    send(path, { body: JSON.stringify(body) })
  return {
    jar,
    limiter,
    send,
    post,
    /** One of our own procedures. */
    call: (path: string, input?: object) =>
      send(
        `/foundation/${path}`,
        { body: JSON.stringify({ json: input }) },
        "/api/rpc"
      ),
    typePassword: (typed = password) =>
      post("/sign-in/email", { email, password: typed }),
    typeCode: (code = rightCode(), more = {}) =>
      post("/two-factor/verify-totp", { code, ...more }),
  }
}
