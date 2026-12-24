import { afterEach, beforeEach, vi } from "vite-plus/test"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { passkeys } from "#/modules/foundation/schema.ts"
import { authenticator } from "./authenticator.ts"
import { ORIGIN, openBrowser } from "./sign-in.ts"

// A page's browser on a device with a fingerprint reader, for code that runs
// there (DN-18): `navigator.credentials` answers with authenticator.ts, and
// `fetch` asks our real server.
export type Asked = {
  publicKey: { challenge: ArrayBuffer }
  signal: AbortSignal
  mediation?: string
}
export type Prompt = (asked: Asked) => Promise<unknown>

const buffer = (text: string) => new Uint8Array(Buffer.from(text, "base64url"))

/** The device's answer as the browser hands it over: buffers, not text. */
const answerWith =
  (
    make: (options: { challenge: string }) => { id: string; response: object }
  ) =>
  async ({ publicKey }: Asked) => {
    const challenge = Buffer.from(publicKey.challenge).toString("base64url")
    const { id, response } = make({ challenge })
    const buffers = Object.entries(response).map(([name, value]) => [
      name,
      typeof value === "string" ? buffer(value).buffer : value,
    ])
    return {
      id,
      rawId: buffer(id).buffer,
      type: "public-key",
      response: {
        ...(Object.fromEntries(buffers) as object),
        getTransports: () => ["internal"],
      },
      getClientExtensionResults: () => ({}),
    }
  }

/** An error of the browser's, which our code knows by its name. */
export const named = (name: string) => Object.assign(new Error(name), { name })

/** A prompt that stays open until it is told to go. */
export const openPrompt: Prompt = ({ signal }) =>
  new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(named("AbortError")))
  })

/** A new device for each test, and no passkeys in the database. */
export function useDevice(owner: { db: PgliteDatabase }) {
  const create = vi.fn<Prompt>()
  const get = vi.fn<Prompt>()
  const signalUnknownCredential = vi.fn<(which: object) => Promise<void>>()
  const mine = {
    create,
    get,
    signalUnknownCredential,
    device: authenticator(),
    /** Every path of our API that was asked. */
    visits: [] as string[],
    /** Another device, with a passkey of its own. */
    another: () => {
      mine.device = authenticator()
      const { device } = mine
      create.mockReset()
      create.mockImplementation(answerWith((asked) => device.create(asked)))
      get.mockReset()
      get.mockImplementation(answerWith((asked) => device.get(asked)))
    },
    /** This page's browser, signed in with the password if it has to be. */
    browser: async (signedIn = false) => {
      const browser = openBrowser(owner.db)
      vi.stubGlobal(
        "fetch",
        async (
          to: string | URL | Request,
          init: { method: string; body?: string }
        ): Promise<Response> => {
          // One of our own procedures (ui/rpc-call.ts).
          if (to instanceof Request)
            return browser.send(
              new URL(to.url).pathname.replace("/api/rpc", ""),
              { body: await to.text() },
              "/api/rpc"
            )
          const url = String(to)
          // Turnstile's yes to the password.
          if (!url.startsWith("/api/auth"))
            return Response.json({ success: true })
          mine.visits.push(url)
          return browser.send(url.replace("/api/auth", ""), init)
        }
      )
      if (signedIn) {
        await browser.typePassword()
        await browser.typeCode()
      }
      return browser
    },
  }
  beforeEach(async () => {
    await owner.db.delete(passkeys)
    mine.visits = []
    mine.another()
    signalUnknownCredential.mockReset().mockResolvedValue()
    class PublicKeyCredential {
      static signalUnknownCredential = signalUnknownCredential
      static isConditionalMediationAvailable = async () => true
      static isUserVerifyingPlatformAuthenticatorAvailable = async () => true
    }
    vi.stubGlobal("PublicKeyCredential", PublicKeyCredential)
    vi.stubGlobal("window", { location: new URL(ORIGIN), PublicKeyCredential })
    vi.stubGlobal("navigator", { credentials: { create, get } })
    vi.stubGlobal("document", { querySelectorAll: () => [{}] })
  })
  afterEach(() => void vi.unstubAllGlobals())
  return mine
}
