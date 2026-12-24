import { readFileSync } from "node:fs"
import type { APIRequestContext } from "@playwright/test"
import { TOKEN_HEADER } from "../../src/lib/turnstile"
import { totp } from "../../scripts/lib/totp"

/** The made-up owner of this run (scripts/e2e-server.ts). */
export const owner = () =>
  JSON.parse(readFileSync(".e2e/owner.json", "utf8")) as {
    email: string
    password: string
    totpSecret: string
    backupCodes: string[]
  }

/** For `test.use`: a browser where nobody is signed in. */
export const SIGNED_OUT = { storageState: { cookies: [], origins: [] } }

export const rightCode = () => totp(owner().totpSecret, Date.now())

/** Calls the API as one of our own pages would. `ip`: five tries a minute
 *  count per address, so each test comes from its own. */
export const apiFrom =
  (request: APIRequestContext, baseURL = "", ip = "192.0.2.1") =>
  (path: string, body: object = {}) =>
    request.post(path, {
      data: body,
      headers: {
        origin: baseURL,
        "sec-fetch-site": "same-origin",
        "cf-connecting-ip": ip,
        [TOKEN_HEADER]: "a token",
      },
    })
