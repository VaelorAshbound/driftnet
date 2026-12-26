import { env, waitUntil } from "cloudflare:workers"
import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import { db, sql } from "void/db"
import { env as secrets } from "void/env"
import {
  guardConsole,
  handleAuth,
  hasSessionCookie,
  type Mailer,
  readSession,
  sendMail,
  timedQuery,
} from "#/modules/foundation"
import tick from "../crons/tick"
import { jobsDeps } from "../queues/_deps"
import consumeJobs from "../queues/jobs"
import { createApi } from "./server/api"
import { handleRequest } from "./server/entry"

// From vite.config.ts: true in an emergency build (DRIFTNET_SW_KILL=1).
declare const __DRIFTNET_SW_KILL__: boolean

// In `vp dev` a library's raw error is for the terminal, where it helps.
if (!import.meta.env.DEV) guardConsole()

// The app's real dependencies are wired here, the one file tests don't load:
// under Vitest, Void's plugin isn't loaded, so void/db has no working db.
const mailer: Mailer = {
  send: (to, mail) =>
    sendMail(
      {
        apiKey: secrets.RESEND_API_KEY,
        from: secrets.MAIL_FROM,
        url: secrets.RESEND_URL,
      },
      to,
      mail
    ),
  later: waitUntil,
}
const api = createApi({
  db,
  mailer,
  jobs: jobsDeps,
  hashKey: () => secrets.LEAD_HASH_KEY,
  async pingDatabase() {
    await timedQuery("foundation.health.ping", () => db.execute(sql`select 1`))
  },
  askAuth: (request, secrets) =>
    handleAuth({ db, mailer, ...secrets }, request),
  readSession: (request, secret) => readSession({ db, secret }, request),
})

/**
 * The Worker's entry (void.config.ts `main`): src/server/entry.ts routes
 * /api/* to Hono and the rest to TanStack Start, in the request context
 * (DN-20), and adds the security headers (DN-6). Without `cloudflare.main`,
 * Void uses Start's default entry and this file is ignored (gotchas,
 * "Void + TypeScript").
 * `queue` and `scheduled` are for this machine: when Void deploys it puts
 * its own in their place, made from the same files (ADR 0011).
 */
export default {
  ...createServerEntry({
    fetch(request, opts) {
      return handleRequest(
        request,
        {
          api: (req) => api.fetch(req, env),
          start: (req) => handler.fetch(req, opts),
          signedIn: (req) => hasSessionCookie(req, secrets.BETTER_AUTH_SECRET),
        },
        { emergency: __DRIFTNET_SW_KILL__ }
      )
    },
  }),
  queue: consumeJobs,
  scheduled: tick,
}
