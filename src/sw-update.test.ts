import { describe, expect, test } from "vite-plus/test"
import { answerPage } from "./sw-update.ts"

const FILES = [
  { url: "/assets/index-new.js", revision: null },
  "/assets/jobs-new.js",
]

/** What a waiting worker answers a page, with this many windows open. */
async function ask(data: unknown, windows = 1, files = FILES) {
  const answers: unknown[] = []
  const queries: unknown[] = []
  let tookOver = false
  await answerPage(
    { data, ports: [{ postMessage: (answer) => answers.push(answer) }] },
    files,
    {
      clients: {
        matchAll: async (query) => {
          queries.push(query)
          return Array.from({ length: windows })
        },
      },
      skipWaiting: async () => {
        tookOver = true
      },
    }
  )
  return { answers, tookOver, queries }
}
const is = (entry: string) => ({ type: "IS_THIS_YOURS", entry })

describe("answerPage", () => {
  test("a page of an older build: no, and the worker goes on waiting", async () => {
    expect(await ask(is("/assets/index-old.js"))).toMatchObject({
      answers: [false],
      tookOver: false,
    })
  })

  test("a page of this build, alone: yes, and the worker takes over", async () => {
    for (const entry of ["/assets/index-new.js", "/assets/jobs-new.js"])
      expect(await ask(is(entry))).toMatchObject({
        answers: [true],
        tookOver: true,
      })
  })

  test("with another window open, which may be older, it waits", async () => {
    const { answers, tookOver, queries } = await ask(
      is("/assets/index-new.js"),
      2
    )
    expect([answers, tookOver]).toEqual([[true], false])
    // Windows it doesn't control yet count too.
    expect(queries).toEqual([{ type: "window", includeUncontrolled: true }])
  })

  test("any other message is not for it", async () => {
    for (const data of [null, "hi", {}, { type: "SKIP_WAITING" }])
      expect(await ask(data)).toEqual({
        answers: [],
        tookOver: false,
        queries: [],
      })
  })
})
