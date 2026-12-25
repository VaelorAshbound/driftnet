import { beforeEach, expect, test, vi } from "vite-plus/test"

beforeEach(() => vi.resetModules())
const load = () => import("./trusted-script-url.ts")

test("a browser without Trusted Types gets the address as it is", async () => {
  const { trustedScriptUrl } = await load()
  expect(trustedScriptUrl("/sw.js", {})).toBe("/sw.js")
})

test("one policy, which vouches for the app's scripts and nothing else", async () => {
  const { SCRIPT_URLS, trustedScriptUrl } = await load()
  let check = (url: string) => url
  const createPolicy = vi.fn<
    (name: string, rules: { createScriptURL: typeof check }) => object
  >((_name, rules) => {
    check = rules.createScriptURL
    return { createScriptURL: (url: string) => ({ checked: check(url) }) }
  })
  const host = { trustedTypes: { createPolicy } } as never
  for (const url of SCRIPT_URLS)
    expect(trustedScriptUrl(url, host)).toEqual({ checked: url })
  expect(createPolicy).toHaveBeenCalledOnce()
  for (const url of ["/sw.js?x", "//evil.example/sw.js", ""])
    expect(() => check(url)).toThrow("not one of the app's scripts")
})
