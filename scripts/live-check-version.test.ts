import { describe, expect, test } from "vite-plus/test"
import { type Fetch, versionCheck } from "./live-check.ts"

const ORIGIN = new URL("https://app.example.test")
/** A worker's precache list, as the build writes it into /sw.js. */
const worker = (...files: string[]) =>
  `x=[${files.map((f) => `{"url":"${f}","revision":null}`).join()}],"driftnet-0a1b2c3d4e5f"`
const live =
  (code: string): Fetch =>
  async () =>
    new Response(code)

describe("versionCheck", () => {
  const built = worker("/assets/index-new.js", "/assets/leads-a.js")

  test("the live app has this build's files, in any order: pass", async () => {
    const code = worker("/assets/leads-a.js", "/assets/index-new.js")
    expect(await versionCheck(live(code), ORIGIN, built)).toEqual({
      name: "the live version is this build (2 files)",
      ok: true,
    })
  })

  test("another version is live: fails, and says how far apart", async () => {
    const code = worker("/assets/index-old.js", "/assets/leads-a.js")
    expect(await versionCheck(live(code), ORIGIN, built)).toMatchObject({
      ok: false,
      detail:
        "1 of this build's files not live, 1 live files not in this build: another version, or dist/ was built again since the deploy",
    })
  })

  test("no build here to compare with: fails, nothing is sent", async () => {
    let sent = 0
    const send: Fetch = async () => {
      sent += 1
      return new Response(built)
    }
    for (const none of [null, "the emergency worker"])
      expect(await versionCheck(send, ORIGIN, none)).toMatchObject({
        ok: false,
        detail: "no dist/client/sw.js with a file list: run it after a build",
      })
    expect(sent).toBe(0)
  })

  test("a failed request fails, with the reason", async () => {
    const down: Fetch = () => Promise.reject(new Error("down"))
    expect(await versionCheck(down, ORIGIN, built)).toMatchObject({
      ok: false,
      detail: "request failed: down",
    })
    const odd: Fetch = () => Promise.reject("odd")
    expect((await versionCheck(odd, ORIGIN, built)).detail).toBe(
      "request failed: odd"
    )
  })
})
