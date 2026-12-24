import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { setTimeout } from "node:timers/promises"
import { test, type APIRequestContext } from "@playwright/test"
import { TOKEN_HEADER } from "../../src/lib/turnstile"
import { totp } from "../../scripts/lib/totp"

/** The made-up owner of this run (scripts/e2e-server.ts). `folder`: of an app
 *  of its own (own-app.ts). */
export const owner = (folder = ".e2e") =>
  JSON.parse(readFileSync(`${folder}/owner.json`, "utf8")) as {
    email: string
    password: string
    totpSecret: string
    backupCodes: string[]
  }

/** For `test.use`: a browser where nobody is signed in. */
export const SIGNED_OUT = { storageState: { cookies: [], origins: [] } }

/** Whether this code is still free, for every test of this run: each counts
 *  once (src/modules/foundation/auth/second-step.ts). */
function take(code: string, folder: string): boolean {
  mkdirSync(`${folder}/codes`, { recursive: true })
  try {
    writeFileSync(`${folder}/codes/${code}`, "", { flag: "wx" })
    return true
  } catch {
    return false
  }
}

/** The codes the server takes now: the last one, this one and the next. */
const codes = (folder?: string) =>
  [-30_000, 0, 30_000].map((ms) =>
    totp(owner(folder).totpSecret, Date.now() + ms)
  )

/** The app's code of now, or the next one, or it waits for one, which
 *  doesn't count as the test's own time. */
export async function rightCode(folder = ".e2e"): Promise<string> {
  for (;;) {
    const code = codes(folder)
      .slice(1)
      .find((free) => take(free, folder))
    if (code) return code
    test.info().setTimeout(test.info().timeout + 1000)
    await setTimeout(1000)
  }
}

export const wrongCode = () =>
  ["000000", "000001", "000002", "000003"].find(
    (code) => !codes().includes(code)
  )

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
