import { readdirSync, readFileSync } from "node:fs"
import { expect, test } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { isUnderLimit } from "./rate-limit.ts"

// DN-97: Cloudflare's limiter is asked before anything else, so when it
// breaks once, that must not break a sign-in.
const limiter = (...answers: (boolean | Error)[]) => {
  const keys: string[] = []
  return {
    keys,
    limit: async ({ key }: { key: string }) => {
      keys.push(key)
      const answer = answers.shift()
      if (answer === undefined || answer instanceof Error)
        throw answer ?? new Error("asked too often")
      return { success: answer }
    },
  }
}
const broken = () => new Error("internal error; reference = made-up")

test.each([true, false])("asked once when it answers: %s", async (success) => {
  const logs = captureLogs()
  const once = limiter(success)
  expect(await isUnderLimit(once, "203.0.113.7")).toBe(success)
  expect(once.keys).toEqual(["203.0.113.7"])
  expect(logs.lines).toEqual([])
})

test.each([true, false])(
  "it breaks: the second answer counts: %s",
  async (success) => {
    const logs = captureLogs()
    const twice = limiter(broken(), success)
    expect(await isUnderLimit(twice, "2001:db8::1")).toBe(success)
    expect(twice.keys).toEqual(["2001:db8:0:0::/64", "2001:db8:0:0::/64"])
    // All of it: whose try it was is not in there.
    expect(logs.lines).toEqual([
      {
        event: "foundation.rate-limit.failed",
        level: "warn",
        module: "foundation",
        error: expect.objectContaining({
          message: "internal error; reference = made-up",
        }),
      },
    ])
  }
)

test("no limiter is asked in another way", () => {
  const direct = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
    .filter((file) =>
      /_LIMITER\.limit\b/.test(readFileSync(`src/${file}`, "utf8"))
    )
  expect(direct).toEqual([])
})

test("it breaks twice: nobody gets past it", async () => {
  captureLogs()
  await expect(
    isUnderLimit(limiter(broken(), broken(), true), undefined)
  ).rejects.toThrow("internal error")
})
