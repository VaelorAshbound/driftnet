import { describe, expect, test } from "vite-plus/test"
import { listBranches, withinCap } from "./neon-branches.ts"

const branch = (name: string) => ({ id: `br-${name}`, name })

describe("Neon branch cap", () => {
  test("follows cursor pages until the last one", async () => {
    const urls: string[] = []
    const pages = [
      { branches: [branch("main"), branch("dev")], pagination: { next: "c1" } },
      { branches: [branch("pr-12")], pagination: {} },
    ]
    const names = await listBranches("proj-1", async (url) => {
      urls.push(url)
      return pages[urls.length - 1]
    })
    expect(names).toEqual(["main", "dev", "pr-12"])
    expect(urls[1]).toContain("cursor=c1")
  })

  test("an unexpected response is an error, never zero branches", async () => {
    await expect(
      listBranches("p", async () => ({ error: "x" }))
    ).rejects.toThrow("unexpected Neon API response")
  })

  test.each([
    [5, 0, true],
    [6, 0, false],
    [4, 1, true],
    [5, 1, false],
  ] as const)("%i branches + %i new within the cap: %s", (count, room, ok) => {
    expect(withinCap(count, room)).toBe(ok)
  })
})
